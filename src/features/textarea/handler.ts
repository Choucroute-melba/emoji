import HTMLEditableHandler from "../../handler/editableHandler";
import EmojiSelector, {ESGeometry, ESPosition} from "emojeezer-library";
import {getFixedPositionNextToElement} from "emojeezer-library/utilities";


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
        this.esPositionMode = "fixed"
    }

    //region protected methods ---

    async getSelectorGeometry(): Promise<{ geometry?: Partial<ESGeometry>, position: Partial<ESPosition> }> {
        const targetRect = this.target.getBoundingClientRect()
        const recommendedAnchor = await this.es.getRecommendedAnchor(targetRect.top + targetRect.height)
        const pos = getFixedPositionNextToElement(this.target, recommendedAnchor === "top-left" ? "down" : "up");
        return {
            position: {
                x: pos.left,
                y: pos.top,
                anchor: recommendedAnchor,
                mode: this.esPositionMode
            },
            geometry: {
                width: Math.max(Math.min(this.target.offsetWidth, 400), 200)
            }
        }
    }
    //endregion
}