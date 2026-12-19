import HTMLEditableHandler from "../../handler/editableHandler";
import {ESGeometry, ESPosition} from "emojeezer-library";
import {getFixedPositionNextToElement, drawRect} from "emojeezer-library/utilities";

export default class HTMLInputHandler extends HTMLEditableHandler<HTMLInputElement> {
    static sites = []
    static targets = ["input"]
    static HandlerName = "HTMLInput"

    readonly HandlerName: string = HTMLInputHandler.HandlerName;

    static canHandleTarget(target: HTMLInputElement): boolean {
        return target.tagName.toLowerCase() == "input" && (target.type == "text" || target.type == "search");
    }
    canHandleTarget = HTMLInputHandler.canHandleTarget

    readonly sites: string[] = HTMLInputHandler.sites;
    readonly targets: string[] = HTMLInputHandler.targets;

    constructor( target: HTMLInputElement) {
        super(target);
        this.esPositionMode = "fixed"
    }

    //region protected methods ---

    async getSelectorGeometry(): Promise<{ geometry?: Partial<ESGeometry>, position: Partial<ESPosition> }> {
        const targetRect = this.target.getBoundingClientRect()
        const removeRect = drawRect(targetRect, "fromViewport")
        const recommendedAnchor = await this.es.getRecommendedAnchor(targetRect.top + targetRect.height)
        const pos = getFixedPositionNextToElement(this.target, recommendedAnchor === "top-left" ? "down" : "up");
        removeRect()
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