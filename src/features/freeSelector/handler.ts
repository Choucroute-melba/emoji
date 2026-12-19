import Handler from "@src/handler/handler";
import { CompactEmoji } from "emojibase";
import { ESGeometry, ESPosition } from "emojeezer-library";

export default class FreeSelectorHandler extends Handler<HTMLElement> {
    static sites: string[] = ["*"];
    static targets: string[] = ["*"];
    static HandlerName: string = "FreeSelector";
    static canHandleTarget(target: any): boolean {
        return true;
    }

    sites: string[] = ["*"];
    targets: string[] = ["*"];
    HandlerName: string = "FreeSelector";

    constructor(target: HTMLElement) {
        super(target);
        this.focusExpectedOn = "selector";
        this.es.showSearchBar = true;
        this.es.showModeSwitcher = true;
        this.es.onSearchTextChanged = (newValue: string) => {
            this.search = newValue;
        }
    }

    canHandleTarget(target: HTMLElement): boolean {
        return true;
    }

    //region protected event listeners
    protected handleDocumentKeyDown(e: KeyboardEvent) {
        if(e.key === "Tab") {
            e.preventDefault();
            e.stopPropagation()
            if(this.es.mode === "searching")
                this.es.mode = "browsing";
            else
                this.es.mode = "searching";
        }
        else if(e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            this.dismissSearch("ESCAPE_KEY")
        }
        else if(this.es.mode !== "browsing")
            super.handleDocumentKeyDown(e);
    }

    // region protected hooks
    protected onEmojiChosen(emoji: CompactEmoji): void {
        navigator.clipboard.writeText(emoji.unicode).then(() => {
            this.log(null, "Emoji copied to clipboard: " + emoji.unicode);
        }, (err) => {
            this.error(null, "Could not copy emoji: ", err);
        });
        this.reportEmojiUsage(emoji).finally(() => {
            this.destroy()
        })
    }

    protected onDestroy(): void {
    }

    // region methods, utilities
    async getSelectorGeometry(): Promise<{ geometry?: Partial<ESGeometry>, position?: Partial<ESPosition> }> {
        const w = window.innerWidth/2 + 100;
        return {
            position: {
                y: 200,
                x: window.innerWidth/2 - w / 2,
                mode: "fixed"
            },
            geometry: {
                width: w
            }
        }
    }

}