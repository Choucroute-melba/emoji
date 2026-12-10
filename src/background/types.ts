/**
 * Represents the configuration settings for a site.
 *
 * @property {string} url - The URL of the site (for the moment sites are identified by their domain name).
 * @property {boolean} enabled - Indicate if autocomplete is enabled for this site, independently of a global disable.
 * @property {boolean} freeSelector - Determines whether free selector is enabled for this site, independently of a global disable.
 */
export type SiteSettings = {
    url: string,
    enabled: boolean,
    freeSelector: boolean
}

export type Locale =
    | 'bn'
    | 'da'
    | 'de'
    | 'en-gb'
    | 'en'
    | 'es-mx'
    | 'es'
    | 'et'
    | 'fi'
    | 'fr'
    | 'hi'
    | 'hu'
    | 'it'
    | 'ja'
    | 'ko'
    | 'lt'
    | 'ms'
    | 'nb'
    | 'nl'
    | 'pl'
    | 'pt'
    | 'ru'
    | 'sv'
    | 'th'
    | 'uk'
    | 'zh-hant'
    | 'zh'
    | 'vi';


export type GlobalSettings = {
    enabled: boolean,
    freeSelector: boolean,
    actionIcon: string,
    useEmojiOfTheDay: boolean,
    keepFreeSelectorEnabled: boolean,
    allowEmojiSuggestions: boolean,
    emojiLocale: Locale,
    enableAutoHide: boolean,
    themeMode: "light" | "dark" | "system" | "color",
    transparentBackground: boolean,
    sites: { [url: string]: SiteSettings },
}