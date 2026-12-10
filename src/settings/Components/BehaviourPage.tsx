import React, {useState} from "react";
import {GlobalSettings, SiteSettings} from "@src/background/types";
import browser from "webextension-polyfill";
import {EmojiCard} from "emojeezer-library";
import {CompactEmoji, Locale} from "emojibase";
import {LOCALES} from "@src/emoji/types";
import './BehaviourPage.css'
import ToggleButton from "@src/Components/ToggleButton";

export default function BehaviourPage(
    {
        settings,
        usageData,
        favoriteEmojis,
        toggleGloballyEnabled,
        toggleFreeSelectorGloballyEnabled,
        toggleKeepFreeSelectorEnabled,
        setEmojiLocale,
        toggleAllowEmojiSuggestions,
        deleteUsageData,
        toggleAutoHide,
        toggleFavoriteEmoji,
        toggleSiteEnabled,
    } : {
        settings: GlobalSettings
        usageData: Map<CompactEmoji, {count: number, firstUsed: number, lastUsed: number, recency: number, frequency: number, score: number}>,
        favoriteEmojis: CompactEmoji[]
        toggleKeepFreeSelectorEnabled: (enable: boolean) => void,
        toggleGloballyEnabled: (enable: boolean) => void,
        toggleFreeSelectorGloballyEnabled: (enable: boolean) => void,
        toggleSiteEnabled: (url: string, enable: boolean) => void,
        toggleAllowEmojiSuggestions: (enable: boolean) => void
        deleteUsageData: () => void,
        toggleFavoriteEmoji: (emoji: CompactEmoji | string) => void,
        setEmojiLocale: (locale: Locale) => Promise<true>,
        toggleAutoHide: () => void,
    }) {

    const disabledSites: SiteSettings[] = [];
    for (let sitesKey in settings.sites) {
        if(!settings.sites[sitesKey].enabled) {
            disabledSites.push(settings.sites[sitesKey]);
        }
    }
    const openShortcutManagementPage = (e: any) => {
        e.preventDefault();
        browser.commands.openShortcutSettings()
    }
    const [freeSelectorCommand, setFreeSelectorCommand] = useState("null");
    browser.commands.getAll().then((commands) => {
        const cmd = commands.find((command) => command.name === "show-free-selector");
        if(cmd) {
            setFreeSelectorCommand(cmd.shortcut || "null");
        }
    })

    const [showDeleteConfirmation, setShowDeleteConfirmation] = useState(false);


    return (
        <>
            <h1>Behaviour and Data Collection</h1>
            <div className={"settingHighlight " + (settings.enabled ? "enabled" : "disabled")}>
                <ToggleButton checked={settings.enabled} onChange={() => {
                    toggleGloballyEnabled(!settings.enabled);
                }}>Enable auto-replace and inline suggestions</ToggleButton>
            </div>
            <div className={"settingHighlight disabled"}>

                    <ToggleButton checked={settings.freeSelector} onChange={(e) => {
                        toggleFreeSelectorGloballyEnabled(!settings.freeSelector);
                    }}>
                        Enable the <code>{freeSelectorCommand}</code> shortcut for easy copy-paste emoji
                    </ToggleButton>
                    <br/>
                    <label style={{marginLeft: "20px", marginTop: "10px", color: (settings.freeSelector ? "inherit" : "gray")}}>
                        <input type={"checkbox"} checked={settings.keepFreeSelectorEnabled} onChange={(e) => {
                            toggleKeepFreeSelectorEnabled(e.target.checked);
                        }} disabled={!settings.freeSelector}/>
                        Keep it enabled even when autocomplete is off
                    </label>
                <p style={{marginTop: "15px", marginBottom: "0px"}} className={"hint"}>You can <a href={"about:addons"} onClick={openShortcutManagementPage}>change this shortcut</a>.
                    See <a
                        href={"https://support.mozilla.org/en-US/kb/manage-extension-shortcuts-firefox"}
                        target={"_blank"}
                    >Mozilla documentation</a> for more information. </p>
            </div>
            <div className={"settingHighlight disabled"}>
                <label>Select language for emojis shortcodes and names : <br/>
                    <LocaleSelect current={settings.emojiLocale} onSelect={setEmojiLocale}/>
                </label>
            </div>

            <h2>Usage data and favorites</h2>
            <div className={"settingHighlight disabled"}>
                <ToggleButton checked={settings.allowEmojiSuggestions} onChange={(e) => {
                    toggleAllowEmojiSuggestions(!settings.allowEmojiSuggestions);
                }} >
                Show emoji suggestions based on your usage
                </ToggleButton>
            </div>
            <div style={{textAlign: "center", marginTop: "10px"}}>
                <button className={"danger"} onClick={() => {setShowDeleteConfirmation(true)}}>Delete History</button>
                {showDeleteConfirmation && <ConfirmUsageDataDeletion onConfirm={deleteUsageData} onCancel={() => {setShowDeleteConfirmation(false)}}/>}
            </div>
            <div className={"emojiUsageList"}>
                {
                    usageData.size === 0 ? <p className={"placeholder"}>No usage data yet</p> : Array.from(usageData.entries()).map(([emoji, data]) => {
                        return <EmojiUsageItem emoji={emoji}
                                               data={data}
                                               key={emoji.hexcode}
                                               isFavorite={favoriteEmojis.findIndex((e) => e.unicode === emoji.unicode) !== -1}
                                               onFavoriteToggle={toggleFavoriteEmoji.bind(null, emoji.hexcode) as (emoji: CompactEmoji) => void}
                        />
                    })
                }
            </div>
            <h3>Your favorites</h3>
            <p className={"hint"}>Your favorites will be shown first when searching for emojis.</p>
            <div className={"favoriteEmojisList"}>
                {
                    favoriteEmojis.length === 0 ? <p className={"placeholder"}>No favorite emojis yet</p> : favoriteEmojis.map((emoji) => {
                        return <div style={{width: "280px", marginRight: "10px"}}><EmojiCard
                            emoji={emoji}
                            selected={true}
                            isFavorite={true}
                            onClick={() => {}}
                            onFavoriteToggle={(e) => {
                                toggleFavoriteEmoji(emoji)
                            }}
                            cardStyle={"full"}
                            key={emoji.hexcode}
                            allowNativeFocus={false}
                        /></div>
                    })
                }
            </div>
            {
                (disabledSites.length > 0) && <h3>Sites where autocomplete is disabled : </h3>
            }
            <div className={"siteBlacklist"}>
                {
                    disabledSites.map((siteSettings) => {
                        return <SiteBlacklistItem siteSettings={siteSettings} key={siteSettings.url} onEnable={() => {
                            toggleSiteEnabled(siteSettings.url, true)
                        }}/>
                    })
                }
            </div>
            <label style={{marginTop: "20px", color: "gray"}}>
                (for testing purposes only, do not change this) : <input type={"checkbox"}
                                                                         checked={settings.enableAutoHide}
                                                                         onChange={(e) => {
                    toggleAutoHide();
                }} /> Enable popup auto-hide
            </label>
        </>
    )
}

function SiteBlacklistItem({siteSettings, onEnable}: {
    siteSettings: SiteSettings,
    onEnable: () => void
}) {
    return (
        <div className={"siteBlacklistItem"}>
            <p>{siteSettings.url}</p>
            <button onClick={() => {onEnable()}}>
                Enable
            </button>
        </div>
    )
}

function EmojiUsageItem({emoji, data, isFavorite, onFavoriteToggle}: {
    emoji: CompactEmoji,
    data: {count: number, firstUsed: number, lastUsed: number, recency: number, frequency: number, score: number}
    isFavorite: boolean,
    onFavoriteToggle: (emoji: CompactEmoji) => void
}) {
    const [displayDetails, setDisplayDetails] = React.useState(false);
    return (
        <div style={{display: "inline-block", margin: "3px"}}>
            <EmojiCard
                emoji={emoji}
                selected={true}
                isFavorite={isFavorite}
                onClick={() => {setDisplayDetails(!displayDetails)}}
                onFavoriteToggle={onFavoriteToggle}
                cardStyle={"square"}
                allowNativeFocus={false}
            />
            {displayDetails && <EmojiUsageDetails emoji={emoji} data={data}/>}
        </div>

    )
}

function EmojiUsageDetails({emoji, data}: {
    emoji: CompactEmoji
    data: {count: number, firstUsed: number, lastUsed: number, recency: number, frequency: number, score: number}
}) {
    return (
        <div className={"emojiUsageDetails"}>
            <p style={{fontSize: "16px", color: "white", fontWeight: "bold", marginBottom: "3px"}}>{emoji.label}</p>
            <p style={{fontSize: "14px", color: "lightgrey", marginTop: "0px"}}>{emoji.shortcodes ? emoji.shortcodes.join(", ") : ""}</p>
            <div style={{marginTop: "7px", fontSize: "12px", color: "white"}}>
                <p>Used {data.count} times</p>
                <p>First used: {new Date(data.firstUsed).toLocaleDateString()}</p>
                <p>Last used: {new Date(data.lastUsed).toLocaleDateString()}</p>
                <p>Recency score: {data.recency.toFixed(4)}</p>
                <p>Frequency score: {data.frequency.toFixed(4)}</p>
                <p>Total score: {data.score.toFixed(4)}</p>
            </div>
        </div>
    )
}

function ConfirmUsageDataDeletion({onConfirm, onCancel}: {onConfirm: () => void, onCancel: () => void}) {
    return (
        <div className={"popupBackground"} onClick={() => {onCancel()}}>
            <div className={"confirmationPopup"}>
                <p>Are you sure you want to delete all your usage data?</p>
                <p>This action cannot be undone.</p>
                <button className={"outlined"} style={{alignSelf: "end"}} onClick={() => {onCancel()}}>Cancel</button>
                <button className={"dangerButton"} style={{alignSelf: "end"}} onClick={() => {onConfirm()}}>Confirm</button>
            </div>
        </div>
    )
}


function LocaleSelect({current, onSelect}: {current: Locale, onSelect: (locale: Locale) => Promise<true>} ) {
    const [requestedLocale, setRequestedLocale] = useState(current);
    return (
        <select name={"emojiLocale"} value={current} disabled={requestedLocale !== current} onChange={(e) => {
            setRequestedLocale(e.target.value as Locale)
            onSelect(e.target.value as Locale).then(() => console.log("Locale changed."))
        }}>
            {
                LOCALES.map((locale) => {
                    return <option key={locale.locale} value={locale.locale}>{locale.emoji} {locale.displayName}</option>
                })
            }
        </select>
    )
}