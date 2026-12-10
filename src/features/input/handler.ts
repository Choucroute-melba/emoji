import HTMLEditableHandler from "../../handler/editableHandler";
import {ESGeometry, ESPosition} from "emojeezer-library";
import {getPositionFromElement} from "emojeezer-library/utilities";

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
    }

    //region protected methods ---

    getSelectorGeometry(): { geometry?: Partial<ESGeometry>, position: Partial<ESPosition> } {
        const pos = getPositionFromElement(this.target);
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