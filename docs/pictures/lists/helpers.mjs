// What several pictures need to find or to do.

export const main = (tab) => tab.locator("main");
export const form = (tab) => tab.locator("form").first();
export const dialog = (tab) => tab.getByRole("dialog");
export const css = (selector) => (tab) => tab.locator(selector);
export const first = (selector) => (tab) => tab.locator(selector).first();
/** A button by its whole name. */
export const button = (name) => (tab) => tab.getByRole("button", { name, exact: true });
/** An element with this text alone. */
export const words = (text) => (tab) => tab.getByText(text, { exact: true });
export const several =
  (...finders) =>
  (tab) =>
    finders.map((find) => find(tab));
/** An input by its whole label. */
export const input = (name) => (tab) => tab.getByLabel(name, { exact: true });
/** The header of a section. */
export const section = (name) => (tab) =>
  tab
    .locator("details")
    .filter({ has: tab.getByRole("heading", { name }) })
    .locator("> summary")
    .first();
