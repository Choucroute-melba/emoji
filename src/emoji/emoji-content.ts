import {CompactEmoji, fetchEmojis, fetchFromCDN, MessagesDataset} from "emojibase"
import browser from "webextension-polyfill";
import {Message, ReadDataMessage} from "../background/messsaging";
import {SearchOption} from "./types";
import * as EmojiUtils from "../background/emoji"
import {Locale} from "@src/background/types";

let cachedFullDataset: Map<number, CompactEmoji[]> | null = null;
let cachedLocale: Locale | null = null;

export async function searchEmoji(query: string, options?: SearchOption) {
    return await browser.runtime.sendMessage<Message>({action: "searchEmojis", data: {query: query, options}}) as CompactEmoji[];
}

export async function getEmojiFromShortCode(sc: string) {
    return await browser.runtime.sendMessage<Message>({action: "getEmojiFromShortCode", data: {sc}}) as CompactEmoji | null;
}

export async function getEmojiFromUnicode(u: string) {
    return await browser.runtime.sendMessage<Message>({action: "getEmojiFromUnicode", data: {u}}) as CompactEmoji | null;
}

export async function getMostUsedEmoji() {
    return await browser.runtime.sendMessage<Message>({action: "getMostUsedEmojis"}) as { emojis: CompactEmoji[], scores: Map<string, number> };
}

export async function getEmojiFromHexcode(h: string) {
    return await browser.runtime.sendMessage<Message>({action: "getEmojiFromHexcode", data: {hexcode: h}}) as CompactEmoji | null;
}

export async function fetchGroups(onlineFirst: boolean = true): Promise<Record<number, string>> {
    const locale = await browser.runtime.sendMessage<ReadDataMessage>({action: "readData", data: {key: "settings.emojiLocale"}}) as Locale;
    let groups = EmojiUtils.getGroupsDataset(locale)
    if(groups)
        return groups
    return await browser.runtime.sendMessage<Message>({action: "fetchGroups"}) as Record<number, string>;
}

export async function getEmojisForGroup(group: number, onlineFirst: boolean = true) {
    const locale = await browser.runtime.sendMessage({action: "readData", data: {key: "settings.emojiLocale"}}) as Locale;
    if(cachedLocale === locale && cachedFullDataset) {
        if(!cachedFullDataset.has(group))
            throw new Error("Group not found in cached dataset");
        return cachedFullDataset.get(group)!;
    }
    console.warn("no cached dataset, fetching from background script. This might take a while.")
    let emojis = EmojiUtils.getEmojisForGroup(group, locale)
    if(emojis)
        return emojis
    return await browser.runtime.sendMessage<Message>({action: "getEmojisForGroup", data: {group}}) as CompactEmoji[];
}

/** Will load and cache the full dataset in the content script. Uses the locale from settings.
 * Tries to get it first from the cache, then from the CDN and finally from the background script */
export async function loadFullDataset() {
    const locale = await browser.runtime.sendMessage({action: "readData", data: {key: "settings.emojiLocale"}}) as Locale;
    if(cachedLocale === locale && cachedFullDataset)
        return;
    // fetch from CDN
    cachedFullDataset = await fetchEmojis(locale, {
        compact: true,
        flat: false,
        shortcodes: ['cldr', 'emojibase']
    }).then((dataset) => {
        const sortedDataset = new Map<number, CompactEmoji[]>();
        console.log(dataset)
        dataset.forEach((emoji) => {
            if(emoji.group === undefined){
                if(sortedDataset.has(-1))
                    sortedDataset.get(-1)!.push(emoji);
                else
                    sortedDataset.set(-1, [emoji]);
                return
            }
            if(sortedDataset.has(emoji.group))
                sortedDataset.get(emoji.group)!.push(emoji);
            else
                sortedDataset.set(emoji.group, [emoji]);
        })
        return sortedDataset;
    }).catch(() => {
        return null
    })
    if(cachedFullDataset) {
        cachedLocale = locale;
        return;
    }
    // TODO : fetch from background script
    cachedFullDataset = await EmojiUtils.loadEmojiDataset(locale)
        .then((dataset) => {
        const sortedDataset = new Map<number, CompactEmoji[]>();
        dataset.forEach((emoji) => {
            if(!emoji.group){
                if(sortedDataset.has(-1))
                    sortedDataset.get(-1)!.push(emoji);
                else
                    sortedDataset.set(-1, [emoji]);
                return
            }
            if(sortedDataset.has(emoji.group))
                sortedDataset.get(emoji.group)!.push(emoji);
            else
                sortedDataset.set(emoji.group, [emoji]);
        })
        return sortedDataset;
    }).catch(() => {
        return null
    })
    if(cachedFullDataset) {
        cachedLocale = locale;
        return;
    }
    cachedLocale = null;
    throw new Error("Failed to load emoji dataset from CDN and background script");
}