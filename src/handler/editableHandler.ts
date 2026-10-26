import Handler, {HandlerStatus} from "./handler";
import {Emoji} from "emojibase";
import {setNativeValue, setValueFromSafeOrigin, verifyEmojiInsertion} from "./utils";

type EditableElement = HTMLInputElement | HTMLTextAreaElement

export default abstract class HTMLEditableHandler<EditableType extends  EditableElement> extends Handler<EditableType> {

    abstract readonly sites: string[]
    abstract readonly targets: string[]
    abstract readonly HandlerName: string

    abstract canHandleTarget(target: EditableType): boolean

    static readonly sites: string[]
    static readonly targets: string[]
    static readonly HandlerName: string

    static canHandleTarget(target: HTMLElement): boolean {
        throw new Error("Method 'canHandleTarget' must be implemented in subclasses.");
    }

    protected searchPosition?: {
        begin: number;
        end: number;
        caret: number;
    }


    private _mode: "selection" | "default" = "selection"
    protected esMode: typeof this.es.mode = "absolute"

    protected constructor(target: EditableType) {
        super(target);
        this.boundHandleKeydown = this.handleKeydown.bind(this)
        this.boundHandleSelectionChange = this.handleSelectionChange.bind(this)
    }

    //region actions

    enable(hidden: boolean = false) {
        this.target.addEventListener('selectionchange', this.boundHandleSelectionChange)
        this.target.addEventListener('keydown', this.boundHandleKeydown as EventListener, {capture: true})

        this.searchPosition = this.getSearchPosition()

        super.enable(hidden);
        if(this.status === HandlerStatus.ACTIVE) {
            this.es.mode = this.esMode
            this.es.geometry = this.getSelectorGeometry()
            if(this.searchResults.length === 0)
                this.es.display = false
        }
    }

    disable() {
        this.target.removeEventListener('selectionchange', this.boundHandleSelectionChange)
        this.target.removeEventListener('keydown', this.boundHandleKeydown as EventListener, {capture: true})
        super.disable();
    }

    show() {
        super.show();
        this.es.mode = this.esMode
        this.es.geometry = this.getSelectorGeometry()
    }

    //endregion

    //region protected hooks

    protected async onEmojiChosen(emoji: Emoji): Promise<void> {
        await this.insertEmoji(emoji)
        this.reportEmojiUsage(emoji)
        this.destroy()
    }

    protected onDestroy() {
        this.log(null, "onDestroy editableHandler")
    }
    //endregion

    //region protected methods

    protected async insertEmoji(emoji: Emoji) {
        if(!this.searchPosition) {
            this.reportError("Search position is undefined, cannot insert emoji", this.active ? "fatal" : "warning");
            return;
        }
        this.disable() // avoid triggering events listeners when changing the value of the input
        const newValue =
            this.target.value.slice(0, this.searchPosition.begin) +
            emoji.emoji +
            this.target.value.slice(this.searchPosition.end);

        const setCursor = () => {
            if(!this.searchPosition) {
                this.reportError("Search position is undefined, cannot insert emoji", this.active ? "fatal" : "warning");
                return;
            }
            this.target.setSelectionRange(
                this.searchPosition.begin + emoji.emoji.length,
                this.searchPosition.begin + emoji.emoji.length
            );
        };

        if (this.detectedFrameworks.includes("Next.js")) {
            this.info(this.target, `Inserting emoji using setValueFromSafeOrigin for Next.js compatibility`, true);
            setValueFromSafeOrigin(this.target, newValue);
            setCursor();
            return;
        }

        // Default: Native setter + input event
        setNativeValue(this.target, newValue);
        setCursor();
        this.target.dispatchEvent(new Event("input", { bubbles: true }));
        this.target.dispatchEvent(new Event("change", { bubbles: true }));

        // Verify and fallback if needed
        await verifyEmojiInsertion(this.target, newValue, () => {
            this.warn(this.target, `Emoji not inserted correctly, falling back to safe-origin injection...`);
            setValueFromSafeOrigin(this.target, newValue);
            setCursor();
        });
    }

    protected getSelectionPosition(): {start: number, end: number, direction: string} {
        return {
            start: this.target.selectionStart!,
            end: this.target.selectionEnd!,
            direction: this.target.selectionDirection!
        }
    }

    /**
     * Return information about the current search position: begin and end of searched text and the caret position.
     * Used by EditableHandler.handleSelectionChange to update the searched text.
     * @protected
     */
    protected getSearchPosition(): {begin: number, end: number, caret: number} {
        const newSelection = this.getSelectionPosition()
        let newSearchPosition = this.searchPosition
        if(!newSearchPosition) {
            newSearchPosition = {
                begin: newSelection.start-1, // minus one to include the colon
                end: newSelection.end,
                caret: newSelection.start
            }
        }
        else if(newSelection.start == newSelection.end) {
            newSearchPosition.caret = newSelection.start
            newSearchPosition.end = newSelection.end
        }
        else {
            newSearchPosition.end = newSelection.end
            newSelection.direction == "forward" ? newSearchPosition.caret = newSelection.end! : newSearchPosition.caret = newSelection.start!
        }

        // this.log(null, `searchPosition : ${newSearchPosition.begin} -> ${newSearchPosition.end} : ${newSearchPosition.caret}`)
        return newSearchPosition
    }

    protected getFieldValue(): string {
        return this.target.value
    }

    protected getSearchValue(): string {
        if(!this.searchPosition) {
            this.reportError("Search position is undefined, cannot insert emoji", this.active ? "fatal" : "warning");
            return "";
        }
        return this.getFieldValue().slice(this.searchPosition.begin+1 , this.searchPosition.end)
    }
    //endregion

    //region protected event listeners

    /**
     *
     * @param e
     * @protected
     */
    protected handleSelectionChange(e: Event) {
        if(!this.active) return
        if(!this.searchPosition) {
            this.reportError("Search position is undefined, cannot insert emoji", "fatal");
            return;
        }
        // this.log(null, "Selection changed")
        const newSearchPosition = this.getSearchPosition()
        if(this.searchPosition.begin >= newSearchPosition.caret) {
            this.dismissSearch("SEARCH_EMPTIED")
            return;
        }
        this.searchPosition = newSearchPosition
        const newSearchValue = this.getSearchValue()
        if(!this.active) return
        this.search = newSearchValue
    }
    private readonly boundHandleSelectionChange: (e: Event) => void

    protected handleKeydown(e: KeyboardEvent): void {
        if(!this.active) return
        if(e.key == "Enter") {
            e.stopPropagation()
            e.preventDefault()
            if(e.ctrlKey)
                this.es.onToggleEmojiFavorite(this.es.getFocusedEmoji())
            else
                this.chooseEmoji(this.es.getFocusedEmoji())
        }
    }
    private readonly boundHandleKeydown: (e: KeyboardEvent) => void
    //endregion

    //region getters and setters

    /**
     * Working mode of the handler:
     * - "selection" means that the search value will be updated using a selection range in the target, update triggered by the `selectionchange` event.
     * - "default" means that the search value will be updated using the input value, update triggered when the search value is changed.
     * @protected
     */
    protected set mode(mode: "selection" | "default") {
        if(this._mode === mode) return
        this._mode = mode
        if(mode == "selection") {
            this.target.addEventListener('selectionchange', this.boundHandleSelectionChange)
        }
        else {
            this.target.removeEventListener('selectionchange', this.boundHandleSelectionChange)
        }
    }
    protected get mode(): "selection" | "default" {
        return this._mode
    }
    //endregion
}