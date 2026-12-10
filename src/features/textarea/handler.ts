import HTMLEditableHandler from "../../handler/editableHandler";
import EmojiSelector, {ESGeometry, ESPosition} from "emojeezer-library";
import {getPositionFromTextareaCaret} from "emojeezer-library/utilities";


export default class TextAreaHandler extends HTMLEditableHandler<HTMLTextAreaElement> {
    static sites = []
    static targets = ["textarea", "div"]
    static HandlerName = "TextArea"

    readonly HandlerName: string = TextAreaHandler.HandlerName;

    static canHandleTarget(target: HTMLTextAreaElement): boolean {
        if(target.tagName.toLowerCase() == "textarea") return true
        return false
    }
    canHandleTarget = TextAreaHandler.canHandleTarget

    readonly sites: string[] = TextAreaHandler.sites;
    readonly targets: string[] = TextAreaHandler.targets;

    constructor(target: HTMLTextAreaElement) {
        super(target);
    }

    //region protected methods ---

    getSelectorGeometry(): { geometry?: Partial<ESGeometry>, position: Partial<ESPosition> } {
        const pos = getPositionFromTextareaCaret(this.target);
        return {
            position: {
                x: pos.position.x,
                y: pos.position.y,
                anchor: pos.placement === "up" ? "bottom-left" : "top-left",
                mode: this.esPositionMode
            },
            geometry: {
                width: Math.max(Math.min(this.target.offsetWidth, 400), 200)
            }
        }
    }
    //endregion
}