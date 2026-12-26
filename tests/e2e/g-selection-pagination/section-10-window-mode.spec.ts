// Section 10.3 — Window-mode infinite scroll on `/audit_log` (batch G).
//
// Read-only batch. The window-mode renderer is `<AsWindowTable>` (selected
// when `tableMeta.kind === "window"`); seed config wires audit_log with
// `kind: "window", limit: 100` (`packages/vue-demo/src/client/domain/tables.ts`
// line 137). Window fetcher uses `DEFAULT_BLOCK_SIZE = 100` —
// `pages?$page=N&$size=100` per block (`vue-table/src/composables/use-table-state.ts`
// line 68).
//
// **Scroll mechanics differ from `<AsTable>`.** `<AsWindowTable>` does NOT
// mount a `[data-virtual-scroll]` container — that selector is only used
// by the standalone `<AsTable>` renderer's TanStack-Virtual virtualizer.
// Window mode uses synthesised wheel events on `.as-window-row-pool` to
// advance `topIndex` (see `as-window-table-base.vue` line 355's
// `@wheel="onWheel"`). To trigger a follow-up `/pages` we dispatch wheel
// events directly on the row pool — same mechanism as the existing 2.6
// test in `a-cells/section-2-cell-rendering.spec.ts`.
//
// The existing `a-cells/section-2-cell-rendering.spec.ts` 2.6 test already
// covers the broad strokes (window pool renders, no `Rows per page` UI,
// scroll triggers a follow-up `/pages`). This batch complements 2.6 with
// the **wire-shape** assertions the prompt asked for: pin `$page` /
// `$size` exactly on both initial and follow-up fetches, and assert the
// no-page-number-UI contract via `.table-pagination`.

import { type Page, expect, test } from "../fixtures";

import { expectSinglePages, gotoTable } from "../helpers";

// ---------------------------------------------------------------------
// Inline helpers — not promoted to the helper barrel (chat-RFC required).

/**
 * Dispatch `n` wheel-down events on `.as-window-row-pool` synchronously
 * inside the page so onWheel batches them in a single rAF — same trick
 * as 2.6 in `a-cells/section-2-cell-rendering.spec.ts` (per-event awaits
 * land on different rAF cycles and the watcher overshoots, so we batch
 * inside `page.evaluate`). Range that yields ONE follow-up fetch:
 * topIndex ∈ [1, 100] with viewport ≤ blockSize. We use 80 wheel ticks
 * to land in the STEADY-fetch zone.
 */
async function wheelRowPoolDown(page: Page, ticks: number): Promise<void> {
  await page.evaluate((n) => {
    const el = document.querySelector(".as-window-row-pool");
    if (!el) throw new Error(".as-window-row-pool not found");
    for (let i = 0; i < n; i++) {
      el.dispatchEvent(new WheelEvent("wheel", { deltaY: 50, bubbles: true, cancelable: true }));
    }
  }, ticks);
}

// ---------------------------------------------------------------------

test.describe("Section 10.3 — Window-mode infinite scroll (audit_log)", () => {
  test("Initial /pages fires $page=1&$size=100 (block size, not default 25)", async ({ page }) => {
    // Capture the very first /pages request fired by audit_log so we
    // can pin its wire shape. We can't wrap `gotoTable` in
    // `expectSinglePages` because the helper itself awaits the
    // response — instead we listen via `page.on("request", ...)` and
    // assert against the captured URL.
    const captured: string[] = [];
    page.on("request", (req) => {
      if (/\/api\/db\/tables\/audit_log\/pages(\?|$)/u.test(req.url())) {
        captured.push(req.url());
      }
    });

    await gotoTable(page, "audit_log");

    // First request observed.
    expect(captured.length).toBeGreaterThan(0);
    const initial = decodeURIComponent(captured[0]!);
    // Window block-aligned wire shape — DEFAULT_BLOCK_SIZE is 100 (NOT
    // the default 25 page size). $page=1 since we're at the top.
    expect(initial).toContain("$size=100");
    expect(initial).toContain("$page=1");

    // No page-number UI on window mode — scenario 10.3 step 2.
    await expect(page.locator(".table-pagination")).toHaveCount(0);
    // Window scroll surface is mounted (.as-window-row-pool, not
    // [data-virtual-scroll] — that's <AsTable>'s virtualizer).
    await expect(page.locator(".as-window-row-pool")).toHaveCount(1);
  });

  test("Wheel-end on row pool fires next-block /pages with $size=100; rows append (no page-number UI)", async ({
    page,
  }) => {
    await gotoTable(page, "audit_log");

    // Sanity-check window-mode markers before the scroll.
    await expect(page.locator(".table-pagination")).toHaveCount(0);
    await expect(page.locator(".as-window-row-pool")).toHaveCount(1);

    // Wheel-down on the row pool — the onWheel handler advances
    // `topIndex` and the fetcher's `loadRange` issues exactly one
    // `/pages` for the next block once topIndex crosses into the
    // uncached region.
    const pool = page.locator(".as-window-row-pool");
    await pool.hover();
    const captured = await expectSinglePages(
      page,
      async () => {
        await wheelRowPoolDown(page, 80);
      },
      { table: "audit_log" },
    );
    const decoded = decodeURIComponent(captured.url);
    // Block-aligned: next block is page 2 (rows 100..199) at $size=100.
    expect(decoded).toContain("$size=100");
    expect(decoded).toContain("$page=2");

    // Page-number UI still absent after the follow-up fetch.
    await expect(page.locator(".table-pagination")).toHaveCount(0);
  });
});

// ---------------------------------------------------------------------
// Section 10.4 — the rows run to the bottom edge of the table box.
//
// The box rarely holds a whole number of rows. The band left under the last
// whole row gets one more "peek" row, cut off by the wrapper; the scroll model
// (`viewportRowCount`) still counts whole rows. `/tasks-window` has a checkbox
// column, so the peek row holds a focusable control.

/** The wrapper's scroll position and visible bottom, and every pool row's box. */
async function poolLayout(page: Page) {
  return page.evaluate(() => {
    const wrapper = document.querySelector<HTMLElement>(".as-window-table-wrapper");
    if (!wrapper) throw new Error(".as-window-table-wrapper not found");
    const head = wrapper.querySelector("thead")?.offsetHeight ?? 0;
    const rows = [...wrapper.querySelectorAll<HTMLElement>(".as-window-row-pool > tr")].map(
      (tr) => {
        const r = tr.getBoundingClientRect();
        return { index: Number(tr.getAttribute("aria-rowindex")), top: r.top, bottom: r.bottom };
      },
    );
    const stride = rows[0] ? rows[0].bottom - rows[0].top : 0;
    const usable = wrapper.clientHeight - head;
    return {
      scrollTop: wrapper.scrollTop,
      bottom: wrapper.getBoundingClientRect().top + wrapper.clientTop + wrapper.clientHeight,
      band: stride > 0 ? usable - Math.floor(usable / stride) * stride : 0,
      rows,
    };
  });
}

test.describe("Section 10.4 — Window rows fill the box (peek row)", () => {
  test("the band under the last whole row shows a clipped row; a double-click stays on it, Tab skips its checkbox, the keyboard brings it into view", async ({
    page,
  }) => {
    await gotoTable(page, "tasks-window", { apiPath: "tasks" });
    await expect(page.locator(".as-window-row-pool > tr.as-window-data-row").first()).toBeVisible();

    // Leave a band at least 10 px tall (rows are taller than 30 px).
    let layout = await poolLayout(page);
    if (layout.band < 10) {
      const size = page.viewportSize()!;
      await page.setViewportSize({ width: size.width, height: size.height + 20 });
      await expect.poll(async () => (await poolLayout(page)).band).toBeGreaterThanOrEqual(10);
    }

    // The last row starts above the wrapper's bottom edge and is cut by it;
    // the row before it is whole. It is rendered a moment after the box has its size.
    await expect
      .poll(async () => {
        layout = await poolLayout(page);
        return layout.rows.at(-1)!.bottom - layout.bottom;
      })
      .toBeGreaterThan(0);
    const peek = layout.rows.at(-1)!;
    const whole = layout.rows.at(-2)!;
    expect(peek.top).toBeLessThan(layout.bottom);
    expect(peek.bottom).toBeGreaterThan(layout.bottom);
    expect(whole.bottom).toBeLessThanOrEqual(layout.bottom + 0.5);
    const firstIndex = layout.rows[0]!.index;
    const rowAt = (index: number) =>
      page.locator(`.as-window-row-pool > tr[aria-rowindex="${index}"]`);
    const peekRow = rowAt(peek.index);

    // Tab never stops on the clipped checkbox (focus would sit on a control
    // the box hides).
    const peekBox = peekRow.locator(".as-table-checkbox");
    await expect(peekBox).toHaveAttribute("tabindex", "-1");
    await rowAt(whole.index).locator(".as-table-checkbox").focus();
    for (let i = 0; i < 4; i++) {
      await page.keyboard.press("Tab");
      expect(await peekBox.evaluate((el) => el === document.activeElement)).toBe(false);
    }
    expect((await poolLayout(page)).scrollTop).toBe(0);

    // A double-click in its visible part is that row's: the rows stay put, so
    // the second click lands on the same row — selected by the first click,
    // unselected by the second (it used to land on the next row and select it).
    const cell = (await peekRow.locator("td").nth(1).boundingBox())!;
    await page.mouse.dblclick(cell.x + 8, peek.top + Math.min(layout.band, 16) / 2);
    await expect(peekRow).toHaveClass(/as-table-row-active/);
    layout = await poolLayout(page);
    expect(layout.rows[0]!.index).toBe(firstIndex);
    expect(layout.scrollTop).toBe(0);
    await expect(page.locator('.as-window-row-pool > tr[aria-selected="true"]')).toHaveCount(0);

    // The keyboard onto the peek row moves the window one row so it shows whole.
    await page.keyboard.press("ArrowUp");
    await expect(rowAt(whole.index)).toHaveClass(/as-table-row-active/);
    expect((await poolLayout(page)).rows[0]!.index).toBe(firstIndex);
    await page.keyboard.press("ArrowDown");
    await expect.poll(async () => (await poolLayout(page)).rows[0]!.index).toBe(firstIndex + 1);
    layout = await poolLayout(page);
    expect(layout.scrollTop).toBe(0);
    const reached = layout.rows.find((r) => r.index === peek.index)!;
    expect(reached.bottom).toBeLessThanOrEqual(layout.bottom + 0.5);
    await expect(peekRow).toHaveClass(/as-table-row-active/);

    // Focusing a control in the (new) peek row would scroll the
    // `overflow-y: hidden` wrapper by script; it is pinned back to 0.
    const next = layout.rows.at(-1)!;
    await rowAt(next.index).locator(".as-table-checkbox").focus();
    await expect.poll(async () => (await poolLayout(page)).scrollTop).toBe(0);
    expect((await poolLayout(page)).rows[0]!.index).toBe(firstIndex + 1);
  });
});
