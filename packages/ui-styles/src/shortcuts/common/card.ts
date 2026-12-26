import { defineShortcuts } from "vunor/theme";

/**
 * `as-card`: the frame of a chart and of a key figure. It is a layer of its own, so that what is in
 * it has its colours also on a page without one.
 *
 * An app with cards of its own puts the class `as-no-card` on the chart or the tiles, or on anything around it:
 * no border, no inner space, no colour. The class itself has no style.
 */
export const cardShortcuts = defineShortcuts({
  "as-card": {
    // `:where` adds no weight: a utility of the app still wins.
    "[&:where(:not(.as-no-card,.as-no-card_*))]:":
      "layer-0 border-1 rounded-r2 p-$m break-inside-avoid",
  },
});
