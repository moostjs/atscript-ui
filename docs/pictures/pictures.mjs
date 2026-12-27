// What is on each picture of the docs, by name. `make.mjs` makes them. The fields:
//
// - `page`, `props`: a file of `pages/`, and what it gets
// - `before(tab, { isPhone })`: what the user has done, as a Playwright test does it
// - `crop(tab)`: one or more elements that are the picture. Everything else is hidden
// - `marks`: at most five, in the order of the legend. `at(tab)` finds the element or several of them (`text`:
//   its text alone, where the element is wider), and `from` is the side on which the number stands: `"left"`,
//   `"right"`, `"top"`, `"bottom"`. The numbers of a side stand in one line in the margin. In a free place
//   within the picture a number stands with `distance`, px from the element. A line leads to the element,
//   with `arrow` for "press here", to a box around an `area`, or to a `bracket` beside several rows. `shift`
//   moves number and line along the element, and the line ends `away` px before it
// - `dialog`: it is as wide as the window lets it be, and fills the screen of a phone, drawn with a `frame` unless
//   that is `false`
// - `focus`, `pointer`: leave the focus or the pointer where it is, when the picture is about it
// - `steps`: the same fields two or three times, each with its number, in `columns` on a wide screen. They go on
//   in the same page; one with `props` begins anew
// - `height` of the window, where a dialog goes by it
// - `margin`: px at a side without numbers
// - `phone`: what is different on a phone. With `desktop` the narrow picture has the buttons of a wide window,
//   where the legend names them
import { filters } from "./lists/filters.mjs";
import { forms } from "./lists/forms.mjs";
import { fields } from "./lists/fields.mjs";
import { numbers } from "./lists/numbers.mjs";
import { start } from "./lists/start.mjs";
import { tables } from "./lists/tables.mjs";
import { styling } from "./lists/styling.mjs";
import { totals } from "./lists/totals.mjs";
import { workflows } from "./lists/workflows.mjs";

export const pictures = {
  ...start,
  ...totals,
  ...numbers,
  ...filters,
  ...tables,
  ...fields,
  ...forms,
  ...styling,
  ...workflows,
};
