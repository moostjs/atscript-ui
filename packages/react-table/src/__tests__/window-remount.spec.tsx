import { StrictMode } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { AsTableRoot, AsWindowTable } from "../index";
import { render } from "./helpers";
import { products, server } from "./server";

const ROW = 48;
const BOX = 36 + 10 * ROW;

// happy-dom has no layout: the box of the rows has room for 10.
beforeEach(() => {
  const heights = { offsetHeight: heightOf, clientHeight: heightOf };
  for (const [name, get] of Object.entries(heights)) {
    vi.spyOn(HTMLElement.prototype, name as "offsetHeight", "get").mockImplementation(get);
  }
});
afterEach(() => void vi.restoreAllMocks());

function heightOf(this: HTMLElement): number {
  if (this.classList.contains("as-window-table-wrapper")) return BOX;
  const rows = this.querySelectorAll(".as-window-row-pool > tr").length * ROW;
  if (this.classList.contains("as-window-row-pool")) return this.children.length * ROW;
  return this.tagName === "TABLE" ? 36 + rows : 0;
}

// WHY: shown again, its `/meta` is there at once, and the first query ran before the table had
// measured its box: it asked for a page of 25, then for the block, then for one past the end.
it.each([
  ["", false],
  [" in StrictMode", true],
])("asks for its rows once, also when it is shown again%s", async (_, strict) => {
  const { pages, ...api } = server(products(97));
  const table = (shown: boolean) => {
    const page = shown && (
      <AsTableRoot {...api}>
        <AsWindowTable rowHeight={ROW} />
      </AsTableRoot>
    );
    return strict ? <StrictMode>{page}</StrictMode> : page;
  };
  const asked = () => pages.mock.calls.splice(0).map(([, page, size]) => [page, size]);
  const { rerender, container } = await render(table(true));
  expect(asked()).toEqual([[1, 100]]);
  for (let time = 0; time < 2; time++) {
    await rerender(table(false));
    await rerender(table(true));
    expect(asked()).toEqual([[1, 100]]);
    expect(container.textContent).toContain("Product 0");
  }
});
