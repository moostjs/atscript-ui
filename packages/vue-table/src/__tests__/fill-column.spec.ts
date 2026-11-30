import { describe, it, expect, vi } from "vitest";
import { mount } from "@vue/test-utils";
import { nextTick } from "vue";
import type { ColumnWidthsMap } from "@atscript/ui-table";
import AsTableBase from "../components/internal/as-table-base.vue";
import AsWindowTable from "../components/as-window-table.vue";
import {
  handleOf,
  mockColumn,
  mountWithTableContext,
  pointerEvent,
  stubRect,
  thByPath,
} from "./helpers";

// `@ui.table.fill` on `b`: it takes the spare width in place of the filler.
const cols = [
  mockColumn("a", { width: "100px" }),
  mockColumn("b", { width: "28ch", fill: true }),
  mockColumn("c", { width: "150px" }),
];
const rows = [{ a: "1", b: "2", c: "3" }];
const widths: ColumnWidthsMap = {
  a: { w: "100px", d: "100px" },
  b: { w: "28ch", d: "28ch" },
  c: { w: "150px", d: "150px" },
};

function colWidth(root: Element, path: string): string {
  return (root.querySelector(`colgroup col[data-column-path="${path}"]`) as HTMLElement).style
    .width;
}

function tableMinWidth(root: Element): string {
  return (root.querySelector("table") as HTMLElement).style.minWidth;
}

/** No filler anywhere; the fill column `b` has no width on its `<col>` / `<th>`. */
function expectFillLayout(root: Element) {
  for (const filler of [".as-col-filler", ".as-th-filler", ".as-td-filler"]) {
    expect(root.querySelector(filler)).toBeNull();
  }
  expect(colWidth(root, "b")).toBe("");
  expect(thByPath(root, "b").style.width).toBe("");
}

/** Drag `th`'s resize handle `dx` px (default 5px to the right), from its right edge. */
function resize(th: HTMLElement, left: number, width: number, dx = 5) {
  stubRect(th, left, width);
  const handle = handleOf(th);
  const edge = left + width;
  handle.dispatchEvent(pointerEvent("pointerdown", { clientX: edge }));
  handle.dispatchEvent(pointerEvent("pointermove", { clientX: edge + dx }));
  handle.dispatchEvent(pointerEvent("pointerup", { clientX: edge + dx }));
}

function mountBase(props: Record<string, unknown> = {}) {
  return mount(AsTableBase, {
    props: { columns: cols, rows, sorters: [], columnWidths: widths, ...props },
  });
}

describe("@ui.table.fill — <AsTableBase>", () => {
  it("renders no filler; the fill column has no width, the others keep theirs", () => {
    const wrapper = mountBase();
    const root = wrapper.element;
    expectFillLayout(root);
    expect(colWidth(root, "a")).toBe("100px");
    expect(thByPath(root, "a").style.width).toBe("100px");
    expect(colWidth(root, "c")).toBe("150px");
    expect(thByPath(root, "c").style.width).toBe("150px");
  });

  it("keeps the table at least as wide as the sum of the column widths", () => {
    const wrapper = mountBase();
    expect(tableMinWidth(wrapper.element)).toBe("max(100%, 100px + 28ch + 150px)");
  });

  it("counts the select column and a fixed column's own width", () => {
    const actions = mockColumn("__actions", { fixed: true, width: "4em" });
    const wrapper = mountBase({ columns: [...cols, actions], select: "multi" });
    expect(tableMinWidth(wrapper.element)).toBe("max(100%, 4em + 100px + 28ch + 150px + 4em)");
  });

  it("the first visible fill column wins", () => {
    const wrapper = mountBase({
      columns: [
        mockColumn("a", { fill: true }),
        mockColumn("b", { fill: true }),
        mockColumn("c", { fill: true }),
      ],
    });
    expect(colWidth(wrapper.element, "a")).toBe("");
    expect(colWidth(wrapper.element, "b")).toBe("28ch");
    expect(colWidth(wrapper.element, "c")).toBe("150px");
  });

  it("without a fill column the filler renders and the table has no inline min-width", () => {
    const wrapper = mountBase({ columns: cols.map((c) => ({ ...c, fill: undefined })) });
    expect(wrapper.element.querySelector(".as-col-filler")).not.toBeNull();
    expect(wrapper.element.querySelector(".as-td-filler")).not.toBeNull();
    expect(tableMinWidth(wrapper.element)).toBe("");
  });

  it("fills from the columns' own widths without a width map", () => {
    const wrapper = mountBase({ columnWidths: {} });
    expectFillLayout(wrapper.element);
    expect(tableMinWidth(wrapper.element)).toBe("max(100%, 100px + 28ch + 150px)");
  });

  it("keeps the filler while any visible column's width is unknown", () => {
    // A stateless table (the filter dropdown's): `a` has no width at all.
    const wrapper = mountBase({
      columnWidths: {},
      columns: [mockColumn("a"), ...cols.slice(1)],
    });
    expect(wrapper.element.querySelector(".as-col-filler")).not.toBeNull();
    expect(wrapper.element.querySelector(".as-td-filler")).not.toBeNull();
    expect(colWidth(wrapper.element, "b")).toBe("28ch");
    expect(tableMinWidth(wrapper.element)).toBe("");
  });

  it("does not fill when the table is not stretched", () => {
    const wrapper = mountBase({ stretch: false });
    expect(colWidth(wrapper.element, "b")).toBe("28ch");
    expect(tableMinWidth(wrapper.element)).toBe("");
    expect(wrapper.element.querySelector(".as-col-filler")).toBeNull();
  });

  it("resizing another column moves it by exactly the drag; the minimum follows", () => {
    const wrapper = mountBase();
    resize(thByPath(wrapper.element, "c"), 400, 150);
    expect(wrapper.emitted("resize")![0]).toEqual(["c", "155px"]);

    const resized = mountBase({ columnWidths: { ...widths, c: { w: "155px", d: "150px" } } });
    expect(thByPath(resized.element, "c").style.width).toBe("155px");
    expect(tableMinWidth(resized.element)).toBe("max(100%, 100px + 28ch + 155px)");
  });

  it("a resized fill column keeps the dragged width as its minimum", () => {
    const wrapper = mountBase();
    // Rendered wider than its 28ch: it holds the spare width.
    resize(thByPath(wrapper.element, "b"), 100, 600);
    expect(wrapper.emitted("resize")![0]).toEqual(["b", "605px"]);

    const resized = mountBase({ columnWidths: { ...widths, b: { w: "605px", d: "28ch" } } });
    // Still no width of its own — it keeps filling — but never below 605px.
    expect(thByPath(resized.element, "b").style.width).toBe("");
    expect(tableMinWidth(resized.element)).toBe("max(100%, 100px + 605px + 150px)");
  });

  it("narrowing the fill column within its spare room keeps its stored width", () => {
    const wrapper = mountBase();
    resize(thByPath(wrapper.element, "b"), 100, 600, -100);
    expect(wrapper.emitted("resize")![0]).toEqual(["b", "28ch"]);
  });

  it.each([
    ["28ch", 224],
    ["14em", 224],
  ])("a fill column stored as %s narrows from its minimum by the drag", (stored, px) => {
    // happy-dom has no layout: the probe that measures the stored width gets `px`.
    const measure = vi
      .spyOn(HTMLElement.prototype, "getBoundingClientRect")
      .mockImplementation(function (this: HTMLElement) {
        const width = this.style.width === stored ? px : 0;
        return {
          width,
          height: 0,
          top: 0,
          left: 0,
          right: width,
          bottom: 0,
          x: 0,
          y: 0,
        } as DOMRect;
      });
    try {
      const wrapper = mountBase({ columnWidths: { ...widths, b: { w: stored, d: "28ch" } } });
      // At its minimum (no spare width): the drag lowers it.
      resize(thByPath(wrapper.element, "b"), 100, px, -40);
      expect(wrapper.emitted("resize")![0]).toEqual(["b", `${px - 40}px`]);
      // With spare width, a drag that stays above it keeps the stored width.
      resize(thByPath(wrapper.element, "b"), 100, 600, -100);
      expect(wrapper.emitted("resize")![1]).toEqual(["b", stored]);
      // The probe is gone.
      expect(wrapper.element.querySelector("table > div")).toBeNull();
    } finally {
      measure.mockRestore();
    }
  });

  it("narrowing the fill column below a stored px width lowers its minimum", () => {
    const wrapper = mountBase({ columnWidths: { ...widths, b: { w: "300px", d: "28ch" } } });
    resize(thByPath(wrapper.element, "b"), 100, 600, -200);
    expect(wrapper.emitted("resize")![0]).toEqual(["b", "300px"]);
    resize(thByPath(wrapper.element, "b"), 100, 600, -350);
    expect(wrapper.emitted("resize")![1]).toEqual(["b", "250px"]);
  });
});

describe("@ui.table.fill — <AsWindowTable>", () => {
  function mountWindow(opts: { seedRows: number; totalCount: number }) {
    return mountWithTableContext(AsWindowTable, {
      columns: cols,
      seedRows: Array.from({ length: opts.seedRows }, (_, i) => ({ id: i, a: "1", b: "2" })),
      totalCount: opts.totalCount,
      // No fetches: the skeleton rows past the seeded ones stay.
      blockQuery: true,
      props: { rowHeight: 32 },
      onReady: (s) => {
        s.viewportRowCount.value = 4;
      },
    });
  }

  it("renders no filler on data or skeleton rows; the fill column has no width", async () => {
    const { wrapper } = mountWindow({ seedRows: 2, totalCount: 10 });
    await nextTick();
    const root = wrapper.element;
    expect(root.querySelectorAll(".as-window-data-row").length).toBe(2);
    expect(root.querySelectorAll(".as-window-skeleton-row").length).toBe(2);
    expectFillLayout(root);
    expect(colWidth(root, "a")).toBe("100px");
    expect(tableMinWidth(root)).toBe("max(100%, 100px + 28ch + 150px)");
  });

  it("a resize through the table state updates the minimum", async () => {
    const { wrapper, state } = mountWindow({ seedRows: 4, totalCount: 4 });
    await nextTick();
    resize(thByPath(wrapper.element, "a"), 0, 100);
    await nextTick();
    expect(state.columnWidths.value.a!.w).toBe("105px");
    expect(thByPath(wrapper.element, "a").style.width).toBe("105px");
    expect(tableMinWidth(wrapper.element)).toBe("max(100%, 105px + 28ch + 150px)");
  });
});
