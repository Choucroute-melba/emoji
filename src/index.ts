//@ts-ignore
__webpack_public_path__ = browser.runtime.getURL('/')

import Handler, {HandlerStatus} from "./handler/handler";
import {
    buildShortcutString,
    chooseAndLoadHandler,
    getAvailableHandlers,
    HandlerManifest
} from "./handler/handlersManager";
import browser from "webextension-polyfill";
import {SiteSettings} from "./background/types";
import {AddDataChangeListenerMessage, EventMessage,} from "./background/messsaging";
import {getDomainName} from "./background/storage-utils";

console.log('Emoji on the go ✨')


const availableHandlers = await getAvailableHandlers();
const disabledHandlers: HandlerManifest[] = []
let currentHandler: Handler<any> | null = null

function disableHandler(handlerName: string) {
    const handlerIndex = availableHandlers.findIndex(h => h.name === handlerName)
    if(handlerIndex !== -1) {
        disabledHandlers.push(availableHandlers[handlerIndex])
        availableHandlers.splice(handlerIndex, 1)
    }
    if(currentHandler && currentHandler.HandlerName === handlerName) {
        currentHandler.destroy()
        currentHandler = null
    }
}

function disableEveryHandleExcept(handlerNames: string[]) {
    for (let i = availableHandlers.length - 1; i >= 0; i--) {
        const handler = availableHandlers[i]
        if (!handlerNames.includes(handler.name))
            disableHandler(handler.name)
    }
    for(let i = disabledHandlers.length - 1; i >= 0; i--) {
        const handler = disabledHandlers[i]
        if (handlerNames.includes(handler.name))
            enableHandler(handler.name)
    }
}

function enableHandler(handlerName: string) {
    const handlerIndex = disabledHandlers.findIndex(h => h.name === handlerName)
    if(handlerIndex !== -1) {
        availableHandlers.push(disabledHandlers[handlerIndex])
        disabledHandlers.splice(handlerIndex, 1)
    }
}

function enableEveryHandlerExcept(handlerNames: string[]) {
    for (let i = disabledHandlers.length - 1; i >= 0; i--) {
        const handler = disabledHandlers[i]
        if (!handlerNames.includes(handler.name))
            enableHandler(handler.name)
    }
    for (let i = availableHandlers.length - 1; i >= 0; i--) {
        const handler = availableHandlers[i]
        if (handlerNames.includes(handler.name))
            disableHandler(handler.name)
    }
}

function isHandlerEnabled(handlerName: string) {
    return availableHandlers.findIndex(h => h.name === handlerName) !== -1
}

async function mainListener(this: any, e: KeyboardEvent | string) {
    try {
        const isCommand = (typeof e === "string")
        const sc = isCommand ? e : buildShortcutString(e);
        const isCombo = isCommand? false : (sc !== e.key);
        console.groupCollapsed(`%c${isCommand ? e : e.code}%c ${isCombo ? sc : (isCommand ? e : e.key)} \tTarget : %c${isCommand ? "" : e.target}`,
            'color: #FFC300; background-color: #201800; border-radius: 3px; padding: 2px 4px;',
            'color: default; background-color: default',
            'color: #999; ');
        console.log(isCommand ? "Command Event" : e.target)
        console.log(sc)

        const domain = window.location.hostname

        const h = await chooseAndLoadHandler(availableHandlers, e).catch((err: Error) => {
            if(err.message === "NO_HANDLER_TRIGGERED") {
                console.info("%cNo handler triggered for this event", 'color: #FF0000; font-weight: bold');
                console.groupEnd()
            }
            else {
                console.groupEnd()
                console.info("%cError while choosing handler: " + err.message, 'color: #FF0000; font-weight: bold');
            }
            return null;
        });

        console.groupEnd()
        if(h) {
            if(!currentHandler) {
                currentHandler = new h((isCommand ? document.activeElement : e.target) as any);

                currentHandler.onExit = () => {
                    currentHandler = null
                    console.log("EmojiSelector closed")
                    window.addEventListener('keydown', mainListener, true)
                };
                currentHandler.readyPromise.then(() => { // Wait for constructor to finish
                    console.log(currentHandler ? `%cHandled by ${currentHandler.HandlerName}` : "%cNo handler found", (currentHandler ? 'color: #00FF00' : 'color: #FF0000') + '; font-weight: bold')

                    if(currentHandler && !(currentHandler.status === HandlerStatus.NOT_READY || currentHandler?.status === HandlerStatus.ERROR))
                    { // Handler may be destroyed during the instantiation
                        window.removeEventListener('keydown', mainListener, true)
                        if (!currentHandler.active)
                            currentHandler.enable();
                    }
                    else if (!currentHandler)
                        console.error("currentHandler is null")
                    else {
                        console.error("Something went wrong while creating the handler");
                    }

                })
                .catch((err) => {
                        console.error("Error while creating the handler", err);
                        currentHandler?.destroy()
                        currentHandler = null;
                    })
            }
            else {
                console.warn("there is already a handler active", currentHandler.HandlerName, "for", currentHandler.target);
            }
        }
    }
    catch (e) {
        console.group("Exception ---")
        console.error(e)
        if(currentHandler)
            currentHandler.destroy()
        console.groupEnd()
    }
}

const oneOffListener = (msg: any, tab: any) => {
    if(typeof msg !== "string")
        return;
    if(msg === "ping") {
        return Promise.resolve(`pong tab ${tab}`);
    }
    mainListener(msg)
}

/*
async function bindIframeListeners() {
    const iframes: HTMLIFrameElement[] = Array.from(document.querySelectorAll('iframe'));
    for (const iframe of iframes) {
        let contentWindow = undefined
        try {
            contentWindow = iframe.contentWindow;
        } catch (e) {}
        if (contentWindow) {
            let hasEmojiListener: boolean
            try {
                hasEmojiListener = (contentWindow as any)._hasEmojiListener;
            } catch (e) {
                hasEmojiListener = false
            }
            if(hasEmojiListener) {
                console.groupCollapsed(`° #${iframe.id}.${iframe.className} - ${iframe.src}`);
            } else {
                console.groupCollapsed(`+ #${iframe.id}.${iframe.className} - ${iframe.src}`);
            }
            contentWindow.addEventListener('keydown', mainListener, true);
            (contentWindow as any)._hasEmojiListener = true;
            (contentWindow as any)._emojiListenerLocation = window.location.href;
            console.log(iframe)
            console.log(contentWindow)
            console.groupEnd();
        } else {
            console.info(`%cNo document found in iframe`, 'color: #4444FF', `#${iframe.id}.${iframe.className} - ${iframe.src}`);
        }
    }
}

async function removeIframeListeners() {
    const iframes: HTMLIFrameElement[] = Array.from(document.querySelectorAll('iframe'));
    for (const iframe of iframes) {
        let contentWindow = undefined
        try {
            contentWindow = iframe.contentWindow;
        } catch (e) {}
        if (contentWindow) {
            console.groupCollapsed(`- #${iframe.id}.${iframe.className} - ${iframe.src}`);
            try {
                contentWindow.removeEventListener('keydown', mainListener, true);
                (contentWindow as any)._hasEmojiListener = false;
            } catch (e) {
                console.error("error while removing iframe listeners", e)
            } finally {
                console.groupEnd()
            }
        }
    }
    return;
}
*/

let mainListenerLoaded = false
let DOMChangesListenerLoaded = false

async function applySettings(settings: SiteSettings) {
    // reset listeners before anything
    window.removeEventListener('keydown', mainListener, true)
    //document.removeEventListener('DOMContentLoaded', bindIframeListeners);
    browser.runtime.onMessage.removeListener(oneOffListener);
    //observer.disconnect();
    //await removeIframeListeners();

    // then enable if needed
    if(settings.enabled || settings.freeSelector) {
        window.addEventListener('keydown', mainListener, true)
        browser.runtime.onMessage.addListener(oneOffListener);
        //document.removeEventListener('DOMContentLoaded', bindIframeListeners);
        //await bindIframeListeners();
        //observer.observe(document.body, {childList: true, subtree: true});
    }

    if(settings.enabled && settings.freeSelector) {
        enableEveryHandlerExcept([])
    }
    else if(settings.enabled && !settings.freeSelector) {
        enableEveryHandlerExcept(["FreeSelector"])
    }
    else if(!settings.enabled && settings.freeSelector) {
        disableEveryHandleExcept(["FreeSelector"])
    }
    else if(!settings.enabled && !settings.freeSelector) {
        disableEveryHandleExcept([])
    }
    siteSettings = settings

    console.log(`Site settings (${tabId}) :`, siteSettings);
    console.log(`enabled : [${availableHandlers.map(h => h.name).join(", ")}]\ndisabled : [${disabledHandlers.map(h => h.name).join(", ")}]`)
}

//const observer = new MutationObserver(bindIframeListeners);

let connected = false;
let tabId = 0;
let frameId = 0;
while (!connected) {
    try {
        tabId = (await browser.runtime.sendMessage({ action: "getTabId" })) as number;
        frameId = (browser.runtime.getFrameId(window))
        connected = true
    }
    catch (e) {
        console.info("backend not ready, retying...")
    }
}
console.info(`Connected to backend, tabId: ${tabId}`)
let siteSettings = await browser.runtime.sendMessage({ action: "getEffectiveModeOnSite", data: { url: window.location.href }}) as SiteSettings
const port = browser.runtime.connect({ name: `emoji-tab-${tabId}${(frameId !== 0) ? `-${frameId}` : ''}` });

port.onMessage.addListener(async (message) => {
    const msg = message as EventMessage
    if(msg.event === "dataChanged") {
        console.log(`dataChanged event : ${msg.data.key} = ${msg.data.value}`)
        const newSettings = await browser.runtime.sendMessage({ action: "getEffectiveModeOnSite", data: { url: window.location.href }}) as SiteSettings
        await applySettings(newSettings)
    }
})

port.postMessage({
    action: "addDataChangeListener",
    data: {
        keys: [
            "settings.*",
            "settings.sites[" + getDomainName(window.location.href) + "]",
            "settings.sites[" + getDomainName(window.location.href) + "].**",
        ]
    }
} as AddDataChangeListenerMessage)

port.onDisconnect.addListener((p) => {
    console.log("disconnected")
    applySettings({
        url: window.location.href,
        enabled: false,
        freeSelector: false
    })
})

console.log(`Site settings (${tabId}) :`, siteSettings);

await applySettings(siteSettings)

/*window.addEventListener('keydown', (e) => {
    if(e.code == "NumpadDivide") {
        const mirror = document.querySelector("#mirrorForCaret") as HTMLDivElement
        if(mirror) {
            if (mirror.style.display === "none") {
                mirror.style.display = "block"
            }
            else {
                mirror.style.display = "none"
            }
        }
    }
});*/
