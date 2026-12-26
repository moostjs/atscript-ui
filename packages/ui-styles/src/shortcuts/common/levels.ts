// The levels of what lies above the page. Overlay and dialog are here and not in vunor, whose
// `popup-card` is at 100.
export const overlayLevel = "z-[100]";
export const dialogLevel = "z-[101]";
/**
 * What opens at a button or an input, which may be in a dialog, and is closed before another
 * dialog opens. One that stays open below a dialog (`as-filters-overflow`) keeps vunor's level.
 */
export const popupLevel = "z-[102]";
/** The whole name of what is cut off, also in a popup. */
export const bubbleLevel = "z-[103]";
