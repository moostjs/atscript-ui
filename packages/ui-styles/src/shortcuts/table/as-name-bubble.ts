import { defineShortcuts } from "vunor/theme";
import { bubbleLevel } from "../common/levels";

/** The whole name where a list, a chip or a header cuts it. The logic makes it and gives it its place. */
export const asNameBubbleShortcuts = defineShortcuts({
  "as-name-bubble": `popup-card ${bubbleLevel} fixed w-max max-w-[min(22em,calc(100vw_-_1.2em))] px-$s py-$xs font-500 leading-[1.35] break-words pointer-events-none`,
});
