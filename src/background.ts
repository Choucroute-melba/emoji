//@ts-ignore
__webpack_public_path__ = browser.runtime.getURL('/')

import './background/user-engagement'
//import {storageWrittenPromise} from "@src/background/reset-storage";
import browser, {Runtime} from "webextension-polyfill";
import {listener} from "@src/background/messagesListener";
import DataManager from "./background/dataManager";
import MessageSender = Runtime.MessageSender;
import {
    getEmojiFromUnicode,
    getEmojiImageUrl, getEmojiOfTheDay, isEmojiHexcode, setActionIcon
    , datasetAvailable, getEmojiDataset, loadEmojiDataset, getGroupsDataset, loadGroupsDataset
} from "./background/emoji";
import {
    handleActivatedTab,
    handleExtensionInstalled,
    handleNavigation,
    handleTabUpdated
} from "@src/background/contentScriptLoader";

//await storageWrittenPromise.then(() => {console.log("Storage written")})

console.log("background.ts");


const dm = new DataManager();

let stepCount = 1

console.log(`${stepCount} - Initializing storage`)
dm.initializeStorage()

if(!dm.storageReady) {
    console.log("Waiting for storage to be ready...")
    await dm.storageReadyPromise
}

stepCount++
console.log(`${stepCount} - Loading emoji dataset`)
const prefLocale = dm.readonlySettings.emojiLocale
if(!getEmojiDataset(prefLocale)) {
    console.info("Emoji dataset not available for locale", prefLocale, "trying to download it")
    await loadEmojiDataset(prefLocale).catch((e) => {
        console.error("Error while downloading emoji dataset for locale", prefLocale, e)
    })
}

if(!getGroupsDataset(prefLocale)) {
    await loadGroupsDataset(prefLocale).catch((e) => {
        console.error("Error while downloading groups dataset for locale", prefLocale, e)
    })
}

stepCount++
console.log(`${stepCount} - Setting up message listener`)
browser.runtime.onMessage.addListener(async (message: any, sender: MessageSender) => {
    return listener(message, sender, dm)
})

stepCount++
console.log(`${stepCount} - Setting up command listener`)
browser.commands.onCommand.addListener((command, tab) => {
    console.log(`Command ${command} for tab ${tab?.id} triggered.`)
    if(!tab) {
        console.warn("No tab information available for command:", command)
        return
    }
    if(tab.id === undefined) {
        console.warn("Tab id is undefined for command:", command)
        return
    }
    browser.tabs.sendMessage<string>(tab.id, command).catch((e) => {
        console.error("Error while sending command to tab", tab.id, e)
    })
})

stepCount++
console.log(`${stepCount} - Setting up script loaders`)
browser.tabs.onActivated.addListener(activeInfo => {
    handleActivatedTab(activeInfo, dm)
})

browser.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
    handleTabUpdated(tabId, changeInfo, tab, dm)
}, {
    properties: ["status"]
})

browser.webNavigation.onCommitted.addListener((details) => {
    handleNavigation(details, dm)
})

stepCount++
console.log(`${stepCount} - convert favorite emojis in the storage from unicode to hexcode`)
console.log("waiting for at least one dataset to be loaded")
const loadedLocale = await datasetAvailable;
console.log("loaded locale :", loadedLocale)
const oldValues = dm.favoriteEmojis
oldValues.forEach((val, index) => {
    console.log("fav :", val)
    if(isEmojiHexcode(val)) {
        return
    }
    const hexcode = getEmojiFromUnicode(val, loadedLocale)?.hexcode
    console.log("hexcode :", hexcode)
    if(!hexcode) {
        return;
    }
    dm.favoriteEmojis[index] = hexcode
    console.log("converted :", dm.favoriteEmojis[index])
})

stepCount++
console.log(`${stepCount} - Convert most used emojis from unicode to hexcode`)
const oldUsages = dm.readonlyEmojiUsage
const newUsages: {[key: string]: any} = {}

for (const [key, usage] of Object.entries(oldUsages)) {
    const hexcode = isEmojiHexcode(key)
        ? key
        : getEmojiFromUnicode(key, loadedLocale)?.hexcode

    if (hexcode) {
        newUsages[hexcode] = usage
    }
}

const forceFuckingDeletion = (k: string, resolve: () => void) => {
    delete dm.emojiUsage[k]
    window.setTimeout(() => {
        if(dm.emojiUsage[k] !== undefined) {
            console.log("deletion failed, retrying")
            forceFuckingDeletion(k, resolve)
        }
        else
            resolve()
    }, 10)
}
const forceFuckingConversion = (k: string, resolve: () => void) => {
    dm.emojiUsage[k] = newUsages[k]
    window.setTimeout(() => {
        if(dm.emojiUsage[k] === undefined) {
            console.log("conversion failed for", k, "fucking retrying")
            forceFuckingConversion(k, resolve)
        }
        else
            resolve()
    }, 10)
}
for(const k of Object.keys(oldUsages)) {
    await new Promise<void>((resolve, reject) => {
        console.log("deleting", k)
        forceFuckingDeletion(k, resolve)
    })
    console.log("deleted", k)
}
console.log("deletion done")

for(let k of Object.keys(newUsages)) {
    console.log(dm.readonlyEmojiUsage)
    const emojiUsageConvertedPromise = new Promise<void>((resolve, reject) => {
        console.log("converting :", k)
        forceFuckingConversion(k, resolve)
    })
    await emojiUsageConvertedPromise
    console.log("converted :", dm.readonlyEmojiUsage[k])
    console.log(dm.readonlyEmojiUsage)
}
console.log("emoji usage conversion done")


stepCount++
console.log(`${stepCount} - Loading content scripts for all active tabs`)
await handleExtensionInstalled(dm)

console.log("done")

console.log("Loading done, getting daily emoji.")

getEmojiOfTheDay(dm.settings.emojiLocale)
    .then(emoji => {
        if(dm.settings.useEmojiOfTheDay && emoji) { // set emoji as the action icon
            console.log("Setting action icon to emoji of the day:", emoji)
            setActionIcon(getEmojiImageUrl(emoji))
        }
        else {
            console.log("Setting action icon to default emoji:", dm.settings.actionIcon)
            setActionIcon(getEmojiImageUrl(dm.settings.actionIcon))
        }
    })

browser.storage.sync.onChanged.addListener((c) => {
    Object.entries(c).forEach(([key, change]) => {
        console.log("sync changed", key, `from ${change.oldValue} -> ${change.newValue}`)
    })
    console.trace()
})
console.log("listening storage")

