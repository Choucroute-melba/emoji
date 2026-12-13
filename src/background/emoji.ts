/**
    this file is meant to run in the background script
 */
import Fuse, {FuseIndex} from "fuse.js";
import {CompactEmoji, fetchEmojis, fetchFromCDN, Locale, MessagesDataset} from "emojibase"
import browser from "webextension-polyfill";
import {EmojiImages, LOCALES, SearchOption} from "../emoji/types";
import DataManager from "./dataManager";
import {resetStorageWithDebugDatas} from "./storage-utils";

let resolvePromise: (locale: Locale) => void = () => {};
let rejectPromise: () => void = () => {};
let promiseResolvedOrRejected = false;
export const datasetAvailable = new Promise<Locale>((resolve, reject) => {
    resolvePromise = (locale: Locale) => {
        if(promiseResolvedOrRejected)
            return;
        promiseResolvedOrRejected = true;
        resolve(locale);
    };
    rejectPromise = () => {
        if(promiseResolvedOrRejected)
            return;
        promiseResolvedOrRejected = true;
        reject();
    };
});

await resetStorageWithDebugDatas()

type FuseEmoji = {
    emoji: string;
    label: string;
    shortcodes: string[];
    tags: string[];
}
function emojibaseToFuse(e: CompactEmoji): FuseEmoji {
    return {
        emoji: e.unicode,
        label: e.label,
        shortcodes: e.shortcodes || [],
        tags: e.tags || []
    }
}
function fuseToEmojiBase(e: FuseEmoji, dataset?: CompactEmoji[]): CompactEmoji {
    if(!dataset)
        dataset = cachedDataStets.get("en")!
    const i =  dataset.findIndex((em) => em.unicode === e.emoji);
    if(i === -1) throw new Error("Emoji not found in dataset: " + e.emoji);
    return dataset[i];
}
function createFuseIndex(dataset: CompactEmoji[] | FuseEmoji[]): FuseIndex<FuseEmoji> {
    if(typeof dataset !== "object" || dataset.length === undefined) throw new Error("Invalid dataset provided");
    if(dataset.length === 0) return Fuse.createIndex([], []);
    return Fuse.createIndex(
        ["tags", "label", "shortcodes"],
        ((dataset[0] as CompactEmoji).hexcode !== undefined) ?
            (dataset as CompactEmoji[]).map(emojibaseToFuse) :
            dataset as FuseEmoji[])
}
function createFuseSearch(dataset: FuseEmoji[], index: FuseIndex<FuseEmoji>) {
    return new Fuse(dataset, {
        threshold: 0.3,
        keys: [
            {name: "label", weight: 0.3},
            {name: "shortcodes", weight: 0.5},
            {name: "tags", weight: 0.2}
        ],
        shouldSort: true,
        ignoreLocation: true,
    }, index);
}

const cachedDataStets = new Map<Locale, CompactEmoji[]>();
const cachedIndex = new Map<Locale, FuseIndex<FuseEmoji>>();
const cachedDataStetsTimeStamps = new Map<Locale, number>();
const cachedGroupsDatasets = new Map<Locale, Record<number, string>>
const cachedGroupsDatasetsTimeStamps = new Map<Locale, number>();
let defaultLocale = browser.i18n.getUILanguage().toLowerCase() as Locale;
/** Determining the local to use **/
// @ts-ignore
if(LOCALES.findIndex(loc => loc.locale === defaultLocale) === -1) {     // check if the default language exists
    const lang = defaultLocale.split("-")[0];
    const langLocale = LOCALES.find(loc => loc.locale.startsWith(lang + "-"));
    if(langLocale) {
        defaultLocale = langLocale.locale;
        console.log(`Using locale "${defaultLocale}" for default emojiLocale setting.`)
    } else {
        defaultLocale = "en" // use "en" as fallback if the browser's locale is not supported
        console.warn(`Default locale "${defaultLocale}" is not supported. Using "en" instead.`)
    }
}
else {
    console.log(`Default locale "${defaultLocale}" is supported.`)
}

// Load cached datasets from browser storage
const storedDatasets = await browser.storage.local.get(null);
for(const key in storedDatasets) {
    if(key.startsWith("emojiDataset.")) {
        if(!key.includes(".timestamp")) {
            const locale = key.replace("emojiDataset.", "") as Locale;
            const data = storedDatasets[key] as CompactEmoji[];
            // if the cached dataset contains Emoji objects, we delete it from the storage
            //@ts-ignore
            if(data[0] && data[0].emoji) {
                console.log(`Deleting obsolete dataset for locale ${locale}. storage key : ${key}`);
                delete storedDatasets[key];
                await browser.storage.local.remove(key);
                continue;
            }
            cachedDataStets.set(locale, data);
            console.log(`locale ${locale} loaded from storage`);
            resolvePromise(locale);
            const timestampKey = "emojiDataset." + locale + ".timestamp";
            const timestamp = storedDatasets[timestampKey] as number | undefined;
            if(timestamp)
                cachedDataStetsTimeStamps.set(locale, timestamp);
            else
                cachedDataStetsTimeStamps.set(locale, Date.now());
            const emojiIndex = createFuseIndex(data);
            cachedIndex.set(locale, emojiIndex);
        }
    }
    if(key.startsWith("groupsDataset.")) {
        if(!key.includes(".timestamp")) {
            const locale = key.replace("groupsDataset.", "") as Locale;
            const data = storedDatasets[key] as Record<number, string>
            cachedGroupsDatasets.set(locale, data)
            const timestampKey = "groupsDataset." + locale + ".timestamp"
            const timestamp = storedDatasets[timestampKey] as number | undefined;
            if(timestamp)
                cachedGroupsDatasetsTimeStamps.set(locale, timestamp);
            else
                cachedGroupsDatasetsTimeStamps.set(locale, Date.now());
        }
    }
}
browser.storage.local.onChanged.addListener((c) => {
    Object.keys(c).forEach((k) => {
        if(k.startsWith("emojiDataset.") || k.startsWith("groupsDataset.") && !k.includes(".timestamp")) {
            const locale = k.replace("emojiDataset.", "").replace("groupsDataset.", "") as Locale;
            if(c[k].newValue !== undefined && k.startsWith("emojiDataset.")) {
                cachedDataStets.set(locale, c[k].newValue as CompactEmoji[]);
                cachedDataStetsTimeStamps.set(locale, Date.now());
                console.log(`Emoji dataset for locale ${locale} updated`);
            }
            else if(c[k].newValue !== undefined && k.startsWith("groupsDataset.")) {
                cachedGroupsDatasets.set(locale, c[k].newValue as Record<number, string>);
                cachedGroupsDatasetsTimeStamps.set(locale, Date.now());
                console.log(`Groups dataset for locale ${locale} updated`);
            }
            else if(!c[k].newValue && k.startsWith("emojiDataset.")) {
                cachedDataStets.delete(locale);
                cachedDataStetsTimeStamps.delete(locale);
                console.log(`Emoji dataset for locale ${locale} deleted`);
            }
            else if(!c[k].newValue && k.startsWith("groupsDataset.")) {
                cachedGroupsDatasets.delete(locale);
                cachedGroupsDatasetsTimeStamps.delete(locale);
                console.log(`Groups dataset for locale ${locale} deleted`);
            }
        }
    })
})
// If there is no default dataset cached, fetch it immediately
if(!cachedDataStets.has(defaultLocale)) {
    console.log("loading default emoji dataset...");
    const emojis = await loadEmojiDataset(defaultLocale);
    console.log("creating index...")
    const emojiIndex = createFuseIndex(emojis);
    cachedIndex.set(defaultLocale, emojiIndex);
    console.log("default emoji dataset (" + defaultLocale + ") loaded.");
    resolvePromise(defaultLocale);
}
if(!cachedGroupsDatasets.has(defaultLocale)) {
    const groups = await loadGroupsDataset(defaultLocale);
}

/**
 * Get emoji dataset for a specific locale, using cached / stored data if available and not expired.
 * @param locale
 * @return {CompactEmoji[]} - return null if the locale is not found.
 */
export function getEmojiDataset(locale: Locale) : CompactEmoji[] | null {
    const cacheExpirationMs = 1000 * 60 * 60 * 24 * 7; // 7 days
    let cacheExpired = false
    if(cachedDataStets.has(locale)) {
        const dataset = cachedDataStets.get(locale)!;
        if(cachedDataStetsTimeStamps.get(locale) && Date.now() - cachedDataStetsTimeStamps.get(locale)! < cacheExpirationMs)
            return dataset;
        else
            cacheExpired = true;

        if(cacheExpired) {
            loadEmojiDataset(locale) // renew the cache
                .catch(e => console.error("Failed to renew cache of emoji dataset for locale " + locale, e));
            return dataset; // don't make the user wait for the fetch
        }
    }


    // if the dataset is not found, return null
    return null;
}

/**
 * will fetch the emoji dataset for a specific locale from emojibase CDN and store it in the cache.
 * @param locale
 * @param useBrowserStorage : boolean - if false, the function won't write datas to browser.storage.local (disable caching)
 */
export async function loadEmojiDataset(locale: Locale, useBrowserStorage: boolean = true) {
    console.log("Fetching emoji dataset for locale " + locale + "...");
    return fetchEmojis(locale, {
        compact: true,
        flat: false,
        shortcodes: ['cldr', 'emojibase']
    }).then(data => {
        cachedDataStets.set(locale, data);
        cachedDataStetsTimeStamps.set(locale, Date.now());
        const index = createFuseIndex(data);
        cachedIndex.set(locale, index);
        if(!useBrowserStorage)
            return data;
        browser.storage.local.set({["emojiDataset." + locale]: data})
            .catch(e => console.error(e))
            .then(() => {
                browser.storage.local.set({["emojiDataset." + locale + ".timestamp"]: Date.now()})
                    .then(() => console.log("Emoji dataset for locale " + locale + " stored in cache."));
            });
        return data;
    }).catch((reason) => {
        console.error("Failed to fetch emoji dataset for locale " + locale + ": ", reason);
        throw reason;
    })
}

/**
 * Will return the group dataset if the corresponding locale is found in cache, otherwise it will return null and will fetch
 * the dataset for the next call.
 * @param locale
 */
export function getGroupsDataset(locale: Locale): Record<number, string> | null {
    const cacheExpirationMs = 1000 * 60 * 60 * 24 * 7; // 7 days
    let cacheExpired = false
    if(cachedGroupsDatasets.has(locale)) {
        if(cachedGroupsDatasetsTimeStamps.get(locale) && Date.now() - cachedGroupsDatasetsTimeStamps.get(locale)! < cacheExpirationMs)
            return cachedGroupsDatasets.get(locale)!;
        else
            cacheExpired = true;
    }
    else {
        loadGroupsDataset(locale) // load the dataset if not cached
            .catch(e => console.error("Failed to load groups dataset for locale " + locale, e));
        return null; // don't make the user wait for the fetch
    }

    if(cacheExpired) {
        loadGroupsDataset(locale) // renew the cache
            .catch(e => console.error("Failed to renew cache of groups dataset for locale " + locale, e));
        return cachedGroupsDatasets.get(locale)!; // don't make the user wait for the fetch
    }
    // if the dataset is not found, return null
    return null;
}

export async function loadGroupsDataset(locale: Locale) {
    return fetchFromCDN(locale+"/messages.json").then((value: unknown) => {
        const data = value as any as MessagesDataset
        const groups = data.groups
        const localizedDataset: Record<number, string> = {}
        groups.forEach((group, index) => {
            if(group.key === "component")
                return
            localizedDataset[group.order] = group.message
        })
        cachedGroupsDatasets.set(locale, localizedDataset)
        cachedGroupsDatasetsTimeStamps.set(locale, Date.now())
        browser.storage.local.set({["groupsDataset." + locale]: localizedDataset})
            .catch(e => console.error(e))
            .then(() => {
                browser.storage.local.set({["groupsDataset." + locale + ".timestamp"]: Date.now()})
                    .then(() => console.log("Groups dataset for locale " + locale + " stored in cache."));
            });
        return localizedDataset;
    }).catch((reason) => {
        console.error("Failed to fetch groups dataset for locale " + locale + ": ", reason);
        throw reason;
    })
}

export function searchEmoji(searchValue: string, dm: DataManager, options?: SearchOption) : CompactEmoji[] {
    const emojis = getEmojiDataset(dm.settings.emojiLocale);
    if(!emojis) throw new Error("Emoji dataset not loaded yet");
    if (!options) {
        options = {};
    }
    if(options.limit === undefined) options.limit = 10;
    if(options.useFavorites === undefined) options.useFavorites = true;
    if(options.useMostUsed === undefined) {
        options.useMostUsed = dm.settings.allowEmojiSuggestions
    }
    if(options.usePreferredGender === undefined) options.usePreferredGender = true;
    if(options.usePreferredSkinTone === undefined) options.usePreferredSkinTone = true;


    const maxResults = options.limit;

    const favorites = options.useFavorites ?
        dm.favoriteEmojis.map(e => getEmojiFromHexcode(e, dm.settings.emojiLocale))
            .filter((e: CompactEmoji | undefined) => e !== undefined)
            .map(emojibaseToFuse) : [];
    const mostUsed = options.useMostUsed ?
        getMostUsedEmoji(dm, maxResults).emojis
            .filter((e: CompactEmoji) => e !== undefined)
            .map(emojibaseToFuse) : [];


    let favResults: FuseEmoji[] = [];
    let mostUsedResults: FuseEmoji[];

    if(searchValue !== "") {
        const favIndex = createFuseIndex(favorites);
        const favFuse = createFuseSearch(favorites, favIndex);
        favResults = favFuse.search(searchValue, {limit: maxResults})
            .map((r: any) => r.item);

        const mostUsedIndex = createFuseIndex(mostUsed);
        const mostUsedFuse = createFuseSearch(mostUsed, mostUsedIndex);
        mostUsedResults = mostUsedFuse.search(searchValue, {limit: maxResults + favResults.length})
            .map((r: any) => r.item);
    }
    else {
        favResults = favorites.slice(0, maxResults);
        mostUsedResults = mostUsed.slice(0, maxResults);
    }

    console.log("Fav results:", favResults);
    console.log("Most used results:", mostUsedResults);

    const mixedResults : FuseEmoji[] = []
    // first emojis that are used a lot and favorites :
    mostUsedResults.forEach(e => {
        if(favResults.some(f => e.emoji === f.emoji) && mixedResults.length < maxResults) {
            mixedResults.push(e)
        }
    })

    // second the remaining favorites
    if(mixedResults.length < maxResults) {
        const remainingFavs = favResults.filter(e => !mixedResults.some(f => e.emoji === f.emoji))
        mixedResults.push(...remainingFavs)
    }

    // third the remaining most used emojis
    if(mixedResults.length < maxResults) {
        const remainingMostUsed = mostUsedResults.filter(e => !mixedResults.some(f => e.emoji === f.emoji))
        mixedResults.push(...remainingMostUsed)
    }

    if(mixedResults.length >= maxResults) {
        return mixedResults.slice(0, maxResults).map(e => fuseToEmojiBase(e, emojis));
    }
    if(searchValue !== "") {
        // last, the search results from the full dataset
        const emojiIndex = cachedIndex.get(dm.settings.emojiLocale)!;
        const fuse = createFuseSearch(emojis.map(emojibaseToFuse), emojiIndex)
        let result = fuse.search(searchValue, {limit: maxResults});
        const otherEmojis = result.map((r: any) => r.item)
            .filter((doc: FuseEmoji) => !mixedResults.some(f => f.emoji === doc.emoji))
            .slice(0, maxResults - mixedResults.length);
        console.log(mixedResults, otherEmojis);
        return mixedResults.concat(otherEmojis).map(e => fuseToEmojiBase(e, emojis));
    }
    else { // no search value, return favs and most used only
        console.log("No search value, returning favs and most used only");
        console.log(mixedResults);
        return mixedResults.map(e => fuseToEmojiBase(e, emojis));
    }
}

export function getEmojiFromShortCode(shortcode: string, locale: Locale): CompactEmoji | undefined {
    const emojis = getEmojiDataset(locale);
    if(!emojis) throw new Error("Emoji dataset for " + locale + " not loaded yet");
    return emojis.find((e) => {
        if(!e.shortcodes) return false;
        return e.shortcodes.includes(shortcode)
    });
}

export function getEmojiFromUnicode(unicode: string, locale: Locale): CompactEmoji | undefined {
    const emojis = getEmojiDataset(locale)
    if(!emojis || emojis.length === 0) throw new Error("Emoji dataset for " + locale + ` not loaded yet, ${emojis}`);
    return emojis.find((e) => e.unicode === unicode);
}

export function getEmojiFromHexcode(hexcode: string, locale: Locale): CompactEmoji | undefined {
    const emojis = getEmojiDataset(locale)
    if(!emojis) throw new Error("Emoji dataset for " + locale + " not loaded yet");
    return emojis.find((e) => e.hexcode === hexcode);
}

export function getGroups(locale: Locale): Record<number, string> {
    return getGroupsDataset(locale) || {};
}

export function getEmojisForGroup(groupId: number, locale: Locale) {
    const dataset = getEmojiDataset(locale)
    if(dataset === null) throw new Error("Emoji dataset for " + locale + " not loaded yet");
    return dataset.filter((e) => e.group === groupId);
}

export function isEmojiHexcode(val: string): boolean {
    return val.length > 4
}

/**
 *
 * @param dm - an instance of DataManager
 * @param items - max number of items to return
 * @returns {emojis: Emoji[], scores: Map<string, number>} an object where emojis is the sorted list of Emoji objects
 * and scores a map from Unicode to the emoji score
 */
export function getMostUsedEmoji(dm: DataManager, items: number = 10): { emojis: CompactEmoji[], scores: Map<string, number>} {
    const emojis = dm.readonlyEmojiUsage
    const results: CompactEmoji[] = []
    let scores = new Map<string, number>()
    const emojisList = Object.keys(emojis)
    for (const emojiName of emojisList) {
        const emojiData = emojis[emojiName]
        const score = calculateEmojiScore(emojiData)
        scores.set(emojiName, score)
    }
    let mostUsedEmojis = Array.from(scores.entries()).sort((a, b) => b[1] - a[1])
    if(items != -1)
        mostUsedEmojis = mostUsedEmojis.slice(0, items)

    for(const e of mostUsedEmojis) {
        const emojiData = getEmojiFromUnicode(e[0], dm.settings.emojiLocale)!
        results.push(emojiData);
    }
    return {emojis: results, scores};
}

export function calculateEmojiSignals({count, firstUsed, lastUsed}: { count: number, firstUsed: number, lastUsed: number}) {
    let frequency = ((lastUsed - firstUsed)) / count
    let recency = 1 / ((Date.now() - lastUsed) / (1000 * 60 * 60 * 24))
    console.log(`Count: ${count}, DeltaTime: ${lastUsed - firstUsed}\nFrequency: ${frequency}, Recency: ${recency}`)
    return {frequency, recency}
}

export function calculateEmojiScore({count, firstUsed, lastUsed}: { count: number, firstUsed: number, lastUsed: number}): number {
    const {frequency, recency} = calculateEmojiSignals({count, firstUsed, lastUsed})
    return frequency * recency
}

export async function getEmojiOfTheDay(locale: Locale): Promise<string | undefined> {
    const res = await fetch("https://emojeezer-website.vercel.app/api/emoji-of-the-day")
    if(!res.ok) {
        throw new Error("Failed to fetch emoji of the day")
    }
    return await res.text()
}

export function getEmojiImageUrl(unicode: string, format: "svg" = "svg"){
    return `https://twemoji.maxcdn.com/v/latest/${format}/${unicode.codePointAt(0)?.toString(16)}.${format}`;
}

/** @param imgUrl should point to a SVG **/
export async function setActionIcon(imgUrl: string) {
    console.log("Setting action icon to " + imgUrl);
    return browser.browserAction.setIcon({
        path: imgUrl
    })
}