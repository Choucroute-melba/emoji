import {createRoot} from "react-dom/client";
import SettingsPage from "./settings/SettingsPage";
import browser, {browserAction} from "webextension-polyfill";
import {EventMessage, Message, SetKeepFreeSelectorEnabledMessage} from "./background/messsaging";
import {GlobalSettings} from "./background/types";
import {parseStorageKey} from "./background/storage-utils";
import {getEmojiFromHexcode, getEmojiFromUnicode, getMostUsedEmoji} from "./emoji/emoji-content";
import {CompactEmoji, Locale} from "emojibase"
import React from "react";
import {calculateEmojiScore, calculateEmojiSignals} from "./background/emoji";

function toggleKeepFreeSelectorEnabled(enable: boolean) {
    browser.runtime.sendMessage({
        action: "setKeepFreeSelectorEnabled",
        data: {
            enabled: enable,
        }
    } as SetKeepFreeSelectorEnabledMessage)
}

function toggleGloballyEnabled(enable: boolean) {
    browser.runtime.sendMessage({
        action: "enable",
        data: {
            enabled: enable,
        }
    } as Message)
}

function toggleFreeSelectorGloballyEnabled(enable: boolean) {
    browser.runtime.sendMessage({
        action: "enableFreeSelector",
        data: {
            enabled: enable,
        }
    })
}

function toggleSiteEnabled(url: string, enable: boolean) {
    browser.runtime.sendMessage({
        action: "enableForSite",
        data: {
            enabled: enable,
            url: url,
        }
    })
}

function toggleAllowEmojiSuggestions(allow: boolean) {
    browser.runtime.sendMessage({
        action: "setAllowEmojiSuggestions",
        data: {
            allow: allow,
        }
    })
}

function toggleAutoHide() {
    browser.runtime.sendMessage({
        action: "toggleAutoHide"
    } as Message)
}

async function deleteUsageData() {
    await browser.runtime.sendMessage({action: "deleteUsageData"})
    window.location.reload();
}

function setEmojiLocale(locale: Locale): Promise<true> {
    return browser.runtime.sendMessage({action: "setEmojiLocale", data: {locale}})
}

function setThemeMode(themeMode: "dark" | "light" | "system" | "color") {
    return browser.runtime.sendMessage<Message>({action: "setThemeMode", data: { mode: themeMode }})
}

function toggleUseTransparentBg() {
    return browser.runtime.sendMessage<Message>({action: "toggleTransparentBackground"})
}

function setActionIcon(icon: string) {
    return browser.runtime.sendMessage<Message>({action: "setActionIcon", data: {unicode : icon}})
}

/**
 * @param emoji - if string, it is a hexcode.
 */
function toggleFavoriteEmoji(emoji: CompactEmoji | string) {
    browser.runtime.sendMessage({
        action: "toggleFavoriteEmoji",
        data: {
            hexcode: typeof emoji === "string" ? emoji : emoji.hexcode
        }
    } as Message)
    const index = favoriteEmojis.findIndex((e) => e.hexcode === (typeof emoji === "string" ? emoji : emoji.hexcode));
    if(index >= 0) favoriteEmojis.splice(index, 1);
    else {
        if(typeof emoji === "string")
            getEmojiFromHexcode(emoji).then(emoji => {
                emoji && favoriteEmojis.push(emoji)
                renderSettings();
            })
        else
            favoriteEmojis.push(emoji);
    }
    renderSettings();
}

function renderSettings() {
    root.render(React.createElement(SettingsPage, {
        settings,
        usageData: usageInfos,
        favoriteEmojis,
        toggleKeepFreeSelectorEnabled,
        toggleGloballyEnabled,
        toggleFreeSelectorGloballyEnabled,
        toggleSiteEnabled,
        toggleAllowEmojiSuggestions,
        deleteUsageData,
        toggleFavoriteEmoji,
        setEmojiLocale,
        toggleAutoHide,
        setThemeMode,
        toggleUseTransparentBg,
        setActionIcon
    }))
}

let theme = await browser.runtime.sendMessage({action: "getCurrentTheme"} as Message);
let settings = (await browser.runtime.sendMessage({action: "getSettings"})) as GlobalSettings;
const port = browser.runtime.connect({name: "settings-page"});

port.onMessage.addListener((message: any) => {
    console.log("Message received:", message);
    const m = message as EventMessage;
    if(m.event !== "dataChanged") return
    console.log("key : ", m.data.key, "\nvalue : ", m.data.value)
    if(m.data.key === "settings") settings = m.data.value as GlobalSettings;
    else {
        switch (m.data.key) {
            case "settings.keepFreeSelectorEnabled":
                settings.keepFreeSelectorEnabled = m.data.value;
                break;
            case "settings.enabled":
                settings.enabled = m.data.value;
                break;
            case "settings.sites":
                settings.sites = m.data.value;
                break;
            case "settings.freeSelector":
                settings.freeSelector = m.data.value;
                break;
            case "settings.allowEmojiSuggestions":
                settings.allowEmojiSuggestions = m.data.value;
                break;
            case "settings.emojiLocale":
                settings.emojiLocale = m.data.value;
                break;
            case "settings.enableAutoHide":
                settings.enableAutoHide = m.data.value;
                break;
            case "settings.themeMode":
                settings.themeMode = m.data.value;
                break;
            case "settings.transparentBackground":
                settings.transparentBackground = m.data.value;
                break;
            case "settings.useEmojiOfTheDay":
                settings.useEmojiOfTheDay = m.data.value;
                break;
            case "settings.actionIcon":
                settings.actionIcon = m.data.value;
                break;
            default: {
                if(m.data.key.startsWith("settings.sites[") || m.data.key.startsWith("settings.sites.")) {
                    const changedSite = parseStorageKey(m.data.key)![2] as string;
                    browser.runtime.sendMessage({action: "getSiteSettings", data: {url: changedSite}})
                        .then((siteSettings: any) => {
                            settings.sites[changedSite] = siteSettings
                            renderSettings();
                        })
                }
            }
        }
    }
    renderSettings();
})

port.postMessage({action: "addDataChangeListener", data: {keys: [
    "settings.**"
]}})

const mostUsed = (await getMostUsedEmoji()).emojis;
const usageData = await browser.runtime.sendMessage<Message>({
    action: "readData",
    data: {
        key: mostUsed.map(emoji => `emojiUsage[${emoji.unicode}]`)
    }
}) as {[key: string]: any}
const usageInfos = new Map<CompactEmoji, {count: number, firstUsed: number, lastUsed: number, recency: number, frequency: number, score: number}>();
for (const emoji of mostUsed) {
    const usage = usageData[`emojiUsage[${emoji.unicode}]`] as {count: number, firstUsed: number, lastUsed: number}
    const signals = calculateEmojiSignals(usage)
    const score = calculateEmojiScore(usage)
    usageInfos.set(emoji, {
        count: usage.count,
        firstUsed: usage.firstUsed,
        lastUsed: usage.lastUsed,
        recency: signals.recency,
        frequency: signals.frequency,
        score: score
    });
}

const favoriteEmojis = (await browser.runtime.sendMessage({action: "getFavoriteEmojis"})) as CompactEmoji[];

const rootElt = document.getElementById('react-root')!;
const root = createRoot(rootElt)



renderSettings();
