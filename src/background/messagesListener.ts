import browser, {Runtime} from "webextension-polyfill";
import MessageSender = Runtime.MessageSender;
import DataManager from "@src/background/dataManager";
import {Message} from "@src/background/messsaging";
import {getActiveTab, getActiveTabUrl} from "@src/background/tabs-utils";
import {getDomainName} from "@src/background/storage-utils";
import {SiteSettings} from "@src/background/types";
import {
    getEmojiDataset, getEmojiFromHexcode,
    getEmojiFromShortCode,
    getEmojiFromUnicode, getEmojiImageUrl, getEmojiOfTheDay,
    getMostUsedEmojis,
    loadEmojiDataset,
    searchEmoji, setActionIcon
} from "@src/background/emoji";
import {CompactEmoji} from "emojibase";

export function listener(message: any, sender: MessageSender, dm: DataManager): Promise<unknown> {
    const p = new Promise<unknown>(async (r, reject) => {
        const resolve = (value: unknown) => {
            console.groupEnd();
            r(value);
        }
        if(message === "ping") {
            console.log("ping from " + (sender.tab ? sender.tab.id : sender.url))
            resolve("pong to sender " + (sender.tab ? sender.tab.id : sender.url))
            return
        }
        if(!dm.storageReady) {
            console.info("Waiting for storage to be ready...")
            await dm.initializeStorage();
        }
        const m = message as Message;
        const activeTab = await getActiveTab()
        console.groupCollapsed(`%c${message.action || message.event}%c`,
            'color: #FFC300; background-color: #201800; border-radius: 3px; padding: 2px 4px;',
            'color: default; background-color: default', message.data);
        console.log("from: ", sender.tab ? `${sender.tab.id} ${sender.tab.url}` : `${sender.url} - ${activeTab?.id} ${activeTab?.url}`);

        switch (m.action) {
            case "readData":
                if(typeof m.data.key === "string") {
                    const data = await dm.readData(m.data.key);
                    console.log("readData: ", m.data.key, data);
                    resolve(data);
                }
                else if(Array.isArray(m.data.key)) {
                    const result: {[key: string]: any} = {};
                    for(const key of m.data.key) {
                        result[key] = await dm.readData(key);
                    }
                    console.log("readData: ", m.data.key, result);
                    resolve(result);
                }
                resolve(undefined);
                break;
            case "getSettings":
                resolve(dm.readonlySettings)
                break;
            case "getSiteSettings": {
                let url = ""
                if (!m.data?.url) {
                    url = await getActiveTabUrl()
                } else url = m.data.url;

                const domain = getDomainName(url)
                let settings: SiteSettings = dm.readonlySettings.sites[domain];
                if (!settings) {
                    settings = {
                        url: domain,
                        enabled: true,
                        freeSelector: true
                    }
                }
                resolve(settings);
            }
                break;
            case "getEffectiveModeOnSite": {
                let url = ""
                if(!m.data?.url)
                    url = await getActiveTabUrl()
                else url = m.data.url
                const domain = getDomainName(url)
                let settings: SiteSettings = dm.readonlySettings.sites[domain];
                if (!settings) {
                    settings = {
                        url: domain,
                        enabled: true,
                        freeSelector: true
                    }
                }
                if(!dm.settings.freeSelector) // free selector is disabled globally
                    settings.freeSelector = false;
                if(!dm.settings.enabled) { // autocomplete is disabled globally
                    settings.enabled = false;
                    if(!dm.settings.keepFreeSelectorEnabled)
                        settings.freeSelector = false;
                }
                if(!settings.enabled && !dm.settings.keepFreeSelectorEnabled) // don't keep the free selector if autocomplete is disabled for the site
                    settings.freeSelector = false;
                resolve(settings);
            }
                break;
            case "enable":
                dm.settings.enabled = m.data.enabled;
                resolve(true);
                break;
            case "enableForSite": {
                let url = ""
                if (!m.data.url) {
                    url = await getActiveTabUrl()
                } else url = m.data.url;
                if (dm.settings.sites[url]) {
                    dm.settings.sites[url].enabled = m.data.enabled;
                }
                else if(!m.data.enabled) {
                    dm.settings.sites[url] = {
                        url: url,
                        enabled: m.data.enabled,
                        freeSelector: true,
                    }
                }
                resolve(true);
            }
                break;
            case "enableFreeSelector":
                dm.settings.freeSelector = m.data.enabled;
                resolve(true);
                break;
            case "enableFreeSelectorForSite": {
                console.info("enableFreeSelectorForSite not implemented yet") // TODO
                resolve(true);
            }
                break;
            case "setKeepFreeSelectorEnabled":
                dm.settings.keepFreeSelectorEnabled = m.data.enabled;
                resolve(true);
                break
            case "reportEmojiUsage":
                if(!dm.settings.allowEmojiSuggestions) {
                    resolve(true)
                    break;
                }
                if(!dm.emojiUsage[m.data.hexcode]) {
                    dm.emojiUsage[m.data.hexcode] = {count: 1, firstUsed: Date.now(), lastUsed: Date.now()}
                }
                else {
                    dm.emojiUsage[m.data.hexcode].count++;
                    dm.emojiUsage[m.data.hexcode].lastUsed = Date.now();
                }
                resolve(true);
                break;
            case "getMostUsedEmojis": {
                const data = getMostUsedEmojis(dm, m.data?.count)
                resolve(data);
            }
                break;
            case "setAllowEmojiSuggestions":
                dm.settings.allowEmojiSuggestions = m.data.allow
                resolve(true);
                break;
            case "deleteUsageData":
                dm.deleteEmojiUsage();
                resolve(true);
                break;
            case "toggleFavoriteEmoji": {
                const index = dm.favoriteEmojis.indexOf(m.data.hexcode)
                if(index == -1)
                    dm.favoriteEmojis.push(m.data.hexcode);
                else {
                    await dm.removeFavoriteEmoji(m.data.hexcode);
                }
                resolve(true);
            }
                break;
            case "toggleAutoHide":
                dm.settings.enableAutoHide = !dm.settings.enableAutoHide;
                resolve(true)
                break;
            case "getFavoriteEmojis": {
                const hexcodes = dm.favoriteEmojis;
                const emojis: CompactEmoji[] = []
                for(const e of hexcodes) {
                    const emojiData = getEmojiFromHexcode(e, dm.settings.emojiLocale)
                    if(!emojiData)
                        throw new Error(`non existent emoji: ${e}`)
                    emojis.push(emojiData);
                }
                resolve(emojis);
            }
                break;
            case "searchEmojis": {
                if(!getEmojiDataset("en"))
                    await loadEmojiDataset("en")
                resolve(searchEmoji(m.data.query, dm, m.data.options))
            }
                break;
            case "getEmojiFromShortCode":
                resolve(getEmojiFromShortCode(m.data.sc, dm.settings.emojiLocale))
                break;
            case "getEmojiFromUnicode":
                resolve(getEmojiFromUnicode(m.data.u, dm.settings.emojiLocale))
                break;
            case "getEmojiFromHexcode":
                resolve(getEmojiFromHexcode(m.data.hexcode, dm.settings.emojiLocale))
                break;
            case "setEmojiLocale":
                loadEmojiDataset(m.data.locale).then(() => {
                    dm.settings.emojiLocale = m.data.locale;
                    resolve(true);
                }).catch(err => {
                    console.error("Error while setting emoji locale:", err)
                    resolve(true)
                })
                break;
            case "getCurrentTheme":
                resolve(browser.theme.getCurrent())
                break;
            case "getTabId":
                resolve(sender.tab?.id);
                break;
            case "declareCustomElement": {
                if(!sender.tab || !sender.tab.id) resolve(true)
                browser.scripting.executeScript({
                    target: {
                        tabId: sender.tab!.id!
                    },
                    func: () => {
                        console.log("Declaring custom element:")
                        // @ts-ignore
                        customElements.define("emoji-selector", window.EmojiSelector)
                    }
                }).then(() => {
                    console.log("Custom element declared")
                    resolve(true)
                })
            }
                break;
            case "setThemeMode":
                dm.settings.themeMode = m.data.mode;
                resolve(true);
                break;
            case "toggleTransparentBackground":
                dm.settings.transparentBackground = !dm.settings.transparentBackground
                resolve(true)
                break;
            case "setActionIcon":
                if(m.data.unicode === "emojiOfTheDay") {
                    dm.settings.useEmojiOfTheDay = true
                    const emoji = await getEmojiOfTheDay(dm.settings.emojiLocale)
                    if(emoji) { // set emoji as the action icon
                        await setActionIcon(getEmojiImageUrl(emoji))
                    }
                }
                else {
                    dm.settings.useEmojiOfTheDay = false
                    if(m.data.unicode === "default")
                        dm.settings.actionIcon = "😉";
                    else
                        dm.settings.actionIcon = m.data.unicode;
                    setActionIcon(getEmojiImageUrl(dm.settings.actionIcon))
                }
                resolve(true)
                break;
            default:
                reject(`Unknown action: ${m.action}`)
                break;
        }
    })
    return p;
}