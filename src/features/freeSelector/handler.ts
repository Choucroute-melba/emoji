import Handler from "@src/handler/handler";
import { CompactEmoji } from "emojibase";
import { ESGeometry } from "../../../../WebStorm/emoji-library/dist/types/emojiSelector";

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

    canHandleTarget(target: HTMLElement): boolean {
        return true;
    }

    protected onEmojiChosen(emoji: CompactEmoji): void {
        navigator.clipboard.writeText(emoji.unicode).then(() => {
            this.log(null, "Emoji copied to clipboard: " + emoji.unicode);
        }, (err) => {
            this.error(null, "Could not copy emoji: ", err);
        });
    }

    protected onDestroy(): void {
    }

    getSelectorGeometry(): Partial<ESGeometry> {
        return {};
    }

}