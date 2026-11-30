/**
 * Inline style for every cell of `<AsWindowTable>`'s row pool. The browser
 * still pans the wrapper sideways from the rows but never vertically — a
 * vertical drag moves the window instead (`onTouchMove`), and the page does
 * not scroll with it even where the browser commits to a pan before the
 * handler can cancel it. On the cells because `touch-action` does not apply to
 * table rows or row groups. (No `pinch-zoom` in the value: Safari drops the
 * whole declaration.)
 */
export const ROW_POOL_CELL_STYLE = Object.freeze({ touchAction: "pan-x" });
