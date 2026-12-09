import browser, {tabs, WebNavigation} from "webextension-polyfill";
import DataManager from "@src/background/dataManager";
import OnCommittedDetailsType = WebNavigation.OnCommittedDetailsType;

export function handleActivatedTab(activeInfo: browser.Tabs.OnActivatedActiveInfoType, dm: DataManager) {
    console.log("Activated tab", activeInfo.tabId);

    if(!dm.hasConnection(`emoji-tab-${activeInfo.tabId}`)) {
        loadContentScript(activeInfo.tabId);
    }
    else {
        // Check if the content script is still responsive by sending a ping message
        tabs.sendMessage(activeInfo.tabId, "ping")
            .then(response => {
                if(!(response as string).startsWith("pong")) {
                    console.warn("Unexpected response from content script:", response);
                }
                else {
                    console.log("Content script is already loaded for tab", activeInfo.tabId);
                }
            })
            .catch(err => {
                console.error("Error sending ping message:", err);
                loadContentScript(activeInfo.tabId);
            });
    }
}

export function handleTabUpdated(tabId: number, changeInfo: browser.Tabs.OnUpdatedChangeInfoType, tab: browser.Tabs.Tab, dm: DataManager) {
    if(changeInfo.status !== "complete")
        return;
    console.log("Updated tab", tabId);
    if(tab.active) {
        if(!dm.hasConnection(`emoji-tab-${tabId}`)) {
            loadContentScript(tabId);
        }
        else {
            // Check if the content script is still responsive by sending a ping message
            tabs.sendMessage(tabId, "ping")
                .then(response => {
                    if(!(response as string).startsWith("pong")) {
                        console.warn("Unexpected response from content script:", response);
                    }
                    else {
                        console.log("Content script is already loaded for tab", tabId);
                    }
                })
                .catch(err => {
                    console.error("Error sending ping message:", err);
                    loadContentScript(tabId);
                });
        }
    }
}

export function handleNavigation(details: OnCommittedDetailsType, dm: DataManager) {
    const {tabId, frameId, url} = details;
    if(frameId === 0) return
    if(!dm.hasConnection(`emoji-tab-${tabId}-${frameId}`)) {
        loadContentScript(tabId, frameId);
    }
    else {
        // Check if the content script is still responsive by sending a ping message
        tabs.sendMessage(tabId, "ping", {frameId: frameId})
            .then(response => {
                if(!(response as string).startsWith("pong")) {
                    console.warn("Unexpected response from content script:", response);
                }
                else {
                    console.log("Content script is already loaded for tab", tabId, "frame ID", frameId);
                }
            })
            .catch(err => {
                console.error("Error sending ping message:", err);
                loadContentScript(tabId, frameId);
            });
    }
}

export async function handleExtensionInstalled(dm: DataManager) {
    console.log("Extension installed or updated");
    const tabsList = await tabs.query({active: true, currentWindow: true});
    for(const tab of tabsList) {
        if (tab.id !== undefined) {
            if (!dm.hasConnection(`emoji-tab-${tab.id}`)) {
                loadContentScript(tab.id);
            }
        }
    }
}

const restrictedUrls = [
    // Firefox and other browser-internal pages
    /^about:/i,
    /^(?:chrome|edge|resource|moz-extension|chrome-extension):/i,
    // Mozilla pages where extensions are restricted
    /^https?:\/\/(?:addons\.mozilla\.org|accounts\.firefox\.com|accounts-static\.cdn\.mozilla\.net|addons\.cdn\.mozilla\.net|discovery\.addons\.mozilla\.org)(?:[/:?#]|$)/i,
    // Built-in PDF viewers and tabs opened directly to PDF or image files
    /\.pdf(?:$|[?#])/i,
    /\.(?:apng|avif|bmp|gif|ico|jpe?g|png|svg|webp)(?:$|[?#])/i,
]

async function loadContentScript(tabId: number, frameId?: number) {
    const tabInfo = await browser.tabs.get(tabId);
    if (tabInfo === undefined) {
        console.error("Tab not found:", tabId);
        return;
    }
    // Checking if the tab is restricted
    if(tabInfo.url === undefined) {
        console.error("Tab URL is undefined:", tabId, tabInfo);
        return;
    }
    for(const pattern of restrictedUrls) {
        if (pattern.test(tabInfo.url)) {
            console.info("Tab URL is restricted, not loading content script:", tabInfo.url, "\ncause : ", pattern);
            return;
        }
    }
    tabs.executeScript(tabId, {file: "content-script-bundle.js", frameId: frameId, matchAboutBlank: true})
        .then(() => {
            console.log("Content script loaded for tab", tabId, ` frame : ${frameId}\n(${tabInfo.title} - ${tabInfo.url})`);
        })
        .catch(err => {
        console.error("Error loading content script:", tabId, ` frame : ${frameId}\n(${tabInfo.title} - ${tabInfo.url})\n`, err);
    });
}