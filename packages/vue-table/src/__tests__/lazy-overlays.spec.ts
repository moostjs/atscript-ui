// @vitest-environment happy-dom
//
// A closed overlay — the row-actions `…` menu, the JSON-cell popover, a
// column-header menu — renders its trigger alone: no reka tree until the
// first open, which mounts the tree already open and keeps it from then on.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createCommentVNode, defineComponent, h, nextTick, ref, type PropType } from "vue";
import { enableAutoUnmount, flushPromises, type VueWrapper } from "@vue/test-utils";
import { DropdownMenuRoot, PopoverRoot } from "reka-ui";
import type { TDbActionInfo } from "@atscript/db-client";
import type { ColumnDef } from "@atscript/ui";
import AsTable from "../components/as-table.vue";
import AsTableBase from "../components/internal/as-table-base.vue";
import AsColumnMenu from "../components/defaults/as-column-menu.vue";
import { createDefaultCellTypes } from "../composables/create-default-cell-types";
import type { TAsTableControls } from "../types";
import { kbd, mockColumn, mountWithTableContext, pointerEvent } from "./helpers";

const block: TDbActionInfo = {
  name: "block",
  label: "Block",
  level: "row",
  processor: "backend",
  value: "/x/block",
  icon: "i-as-block",
};
const lock: TDbActionInfo = { ...block, name: "lock", label: "Lock", icon: "i-as-lock" };

const columns = [
  mockColumn("name"),
  mockColumn("address", { type: "object", sortable: false, filterable: false }),
];
const rows = [
  { id: 1, name: "Ann", address: { city: "Oslo" } },
  { id: 2, name: "Bob", address: { city: "Rome" } },
];

/** Mounts the table; every test starts with no reka overlay tree mounted. */
function setup(controls?: TAsTableControls) {
  const { wrapper, state } = mountWithTableContext(AsTable, {
    columns,
    seedRows: rows,
    selection: { rowValueFn: (row) => row.id },
    controls,
    types: createDefaultCellTypes(),
    decorateDef: (def) => {
      def.actions = { ...def.actions, row: [block, lock] };
    },
    props: { select: "multi", rowActionsColumn: "last" },
  });
  expect(rekaTrees(wrapper)).toEqual(NONE);
  return { wrapper, state };
}

/** Reka overlay trees mounted under the table (a closed overlay mounts none). */
function rekaTrees(wrapper: VueWrapper) {
  return {
    menus: wrapper.findAllComponents(DropdownMenuRoot).length,
    popovers: wrapper.findAllComponents(PopoverRoot).length,
    teleports: wrapper.findAllComponents({ name: "Teleport" }).length,
  };
}
const NONE = { menus: 0, popovers: 0, teleports: 0 };

const el = (wrapper: VueWrapper, selector: string) => wrapper.get<HTMLElement>(selector).element;

function key(target: Element, k: string): KeyboardEvent {
  const ev = kbd({ key: k, bubbles: true });
  target.dispatchEvent(ev);
  return ev;
}

/** A trigger's attributes, less the ids reka links it by (`id`, `aria-controls`). */
function triggerAttrs(trigger: Element) {
  return Object.fromEntries(
    Array.from(trigger.attributes)
      .filter((a) => a.name !== "id" && a.name !== "aria-controls")
      .map((a) => [a.name, a.value]),
  );
}

/** Let reka finish: mount flush, auto-focus, and its `setTimeout` focus return. */
async function settle() {
  await flushPromises();
  await new Promise((r) => setTimeout(r, 0));
  await flushPromises();
}

const ROW_MENU = "tbody tr:first-child .as-row-actions-more";
const JSON_CELL = "tbody tr:first-child .as-cell-json-trigger";
const HEADER = 'th[data-column-path="name"] .as-th-btn';
const CUSTOM = 'th[data-column-path="name"] .custom-trigger';

/**
 * A replacement header cell (`controls.headerCell`): the default column menu
 * around its own `<span>` trigger instead of `.as-th-btn`, after a comment (a
 * `v-if` that is off), so the trigger renders as a fragment. `sort` turns the
 * menu's only item on and off.
 */
function customHeaderCell(onSort = vi.fn(), sort = ref(true)) {
  return defineComponent({
    inheritAttrs: false,
    props: { column: { type: Object as PropType<ColumnDef>, required: true } },
    setup: (props) => () =>
      h(
        AsColumnMenu,
        { column: props.column, config: { sort: sort.value }, onSort },
        {
          default: ({ open }: { open: boolean }) => [
            createCommentVNode("v-if", true),
            h(
              "span",
              { class: "custom-trigger", tabindex: 0, "data-open": String(open) },
              props.column.label,
            ),
          ],
        },
      ),
  });
}

const overlays = [
  { label: "row actions", trigger: ROW_MENU, popup: "menu", content: ".as-row-actions-menu" },
  { label: "JSON cell", trigger: JSON_CELL, popup: "dialog", content: ".as-cell-json-popup" },
  { label: "column menu", trigger: HEADER, popup: "menu", content: ".as-column-menu-content" },
] as const;
const menus = overlays.filter((o) => o.popup === "menu");

/** The first item of the open menu `content`. */
const firstItem = (content: string) =>
  document.body.querySelector<HTMLElement>(`${content} [role="menuitem"]`);

/** A mouse press: the `pointerdown` tells reka's menus the keyboard is not in use. */
function press(target: HTMLElement) {
  target.dispatchEvent(pointerEvent("pointerdown", { button: 0 }));
  target.click();
}

// happy-dom focuses any element; a browser skips one that is not focusable,
// such as the popover's content wrapper — whose focus would read as a focus
// outside here and dismiss the popover.
const nativeFocus = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "focus")!.value as (
  this: HTMLElement,
  options?: FocusOptions,
) => void;
beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, "focus").mockImplementation(function (
    this: HTMLElement,
    options?: FocusOptions,
  ) {
    if (this.matches("button, a[href], input, select, textarea, [tabindex]")) {
      nativeFocus.call(this, options);
    }
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});
// An open column menu listens on `window`: unmount, so none outlives its test —
// before the body is cleared (after hooks run last-registered first).
enableAutoUnmount(afterEach);

describe("lazy overlays", () => {
  it("a table mounts no reka overlay tree before any interaction", () => {
    const { wrapper } = setup();
    expect(wrapper.findAll(".as-row-actions-more")).toHaveLength(2);
    expect(wrapper.findAll(".as-cell-json-trigger")).toHaveLength(2);
    expect(wrapper.findAll("thead .as-th-btn")).toHaveLength(2);
  });

  it.each(overlays)("$label: a click opens it, then close and reopen work", async (o) => {
    const { wrapper } = setup();
    const closed = triggerAttrs(el(wrapper, o.trigger));
    expect(closed).toMatchObject({ "aria-haspopup": o.popup, "aria-expanded": "false" });

    el(wrapper, o.trigger).click();
    await settle();
    expect(document.body.querySelector(o.content)).not.toBeNull();
    // The first open mounts exactly this overlay's tree, nothing else's.
    const opened = rekaTrees(wrapper);
    expect(opened.menus + opened.popovers).toBe(1);
    expect(opened.teleports).toBe(1);
    const trigger = el(wrapper, o.trigger);
    expect(trigger.getAttribute("aria-expanded")).toBe("true");

    key(document.activeElement!, "Escape");
    await settle();
    expect(document.body.querySelector(o.content)).toBeNull();
    // Reka's own closed trigger carries exactly what the lazy one did.
    expect(triggerAttrs(el(wrapper, o.trigger))).toEqual(closed);
    // Closing keeps the tree mounted — the next open is reka's own.
    expect(rekaTrees(wrapper)).toEqual(opened);

    el(wrapper, o.trigger).click();
    await settle();
    expect(document.body.querySelector(o.content)).not.toBeNull();
    expect(el(wrapper, o.trigger).getAttribute("aria-expanded")).toBe("true");
  });

  it("row actions: a click on the trigger never reaches the row, closed or mounted", async () => {
    const { wrapper, state } = setup();
    el(wrapper, ROW_MENU).click();
    await settle();
    expect(document.body.querySelector(".as-row-actions-menu")).not.toBeNull();
    // Again on reka's own trigger, which closes the menu.
    el(wrapper, ROW_MENU).click();
    await settle();
    expect(document.body.querySelector(".as-row-actions-menu")).toBeNull();
    expect(state.selectedRows.value).toEqual([]);
    expect(state.activeIndex.value).toBe(-1);
    expect(wrapper.findComponent(AsTableBase).emitted("row-click")).toBeUndefined();
  });

  // `setup()` checks that no reka menu is mounted, so reka's keyboard tracker —
  // which runs only while a menu is mounted — has not seen the opening key.
  it.each(
    menus.flatMap(({ label, trigger, content }) =>
      Object.entries({ Enter: "Enter", Space: " ", ArrowDown: "ArrowDown" }).map(
        ([keyName, k]) => ({ label, trigger, content, keyName, k }),
      ),
    ),
  )(
    "$label: $keyName opens it on its first item and keeps reka's focus round-trip",
    async ({ trigger: selector, content, k }) => {
      const { wrapper } = setup();
      const closed = el(wrapper, selector);
      closed.focus();

      expect(key(closed, k).defaultPrevented).toBe(true);
      await settle();
      expect(document.body.querySelector(content)).not.toBeNull();
      // The first item takes focus, though the focused trigger was replaced.
      expect(closed.isConnected).toBe(false);
      expect(document.activeElement).toBe(firstItem(content));

      key(document.activeElement!, "Escape");
      await settle();
      expect(document.body.querySelector(content)).toBeNull();
      // Focus returns to the trigger reka mounted.
      expect(document.activeElement).toBe(el(wrapper, selector));

      // A later pointer open is reka's own: the menu itself takes focus.
      press(el(wrapper, selector));
      await settle();
      expect(document.activeElement).toBe(document.body.querySelector(content));
    },
  );

  it.each(menus)("$label: a pointer first open focuses the menu itself", async (o) => {
    const { wrapper } = setup();
    press(el(wrapper, o.trigger));
    await settle();
    expect(document.activeElement).toBe(document.body.querySelector(o.content));
  });

  it("row actions: a menu whose tree unmounts comes back closed and lazy", async () => {
    const { wrapper, state } = setup();
    el(wrapper, ROW_MENU).click();
    await settle();
    expect(document.body.querySelector(".as-row-actions-menu")).not.toBeNull();

    // Live data leaves the row one action: the cell renders it as its own
    // button, and the menu's tree unmounts with the `…` branch.
    state.results.value = [{ ...rows[0], $actions: ["block"] }, rows[1]!];
    await settle();
    expect(wrapper.find(ROW_MENU).exists()).toBe(false);
    expect(document.body.querySelector(".as-row-actions-menu")).toBeNull();

    // Both actions are back: the `…` button returns closed, with no reka tree.
    state.results.value = rows;
    await settle();
    expect(document.body.querySelector(".as-row-actions-menu")).toBeNull();
    expect(rekaTrees(wrapper)).toEqual(NONE);
    expect(triggerAttrs(el(wrapper, ROW_MENU))).toMatchObject({
      "aria-expanded": "false",
    });
  });

  // Row cells are reused by position (a window-table scroll, a new page): a
  // menu opened for one row must not stay open over another and act on it.
  it("row actions: an open menu closes when its cell shows another row, not on a refetch", async () => {
    const { wrapper, state } = setup();
    el(wrapper, ROW_MENU).click();
    await settle();
    expect(document.body.querySelector(".as-row-actions-menu")).not.toBeNull();

    // A refetch: the same row as a new object keeps the menu open.
    state.results.value = [{ ...rows[0] }, rows[1]!];
    await settle();
    expect(document.body.querySelector(".as-row-actions-menu")).not.toBeNull();

    // Another row in the same place closes it.
    state.results.value = [{ ...rows[0], id: 9, name: "Eve" }, rows[1]!];
    await settle();
    expect(document.body.querySelector(".as-row-actions-menu")).toBeNull();
  });

  it("column menu: a menu whose tree unmounts comes back closed and lazy", async () => {
    const sort = ref(true);
    const { wrapper } = setup({ headerCell: customHeaderCell(vi.fn(), sort) });
    el(wrapper, CUSTOM).click();
    await settle();
    expect(document.body.querySelector(".as-column-menu-content")).not.toBeNull();

    // The menu loses its only item: the slot renders alone, the tree unmounts.
    sort.value = false;
    await settle();
    expect(document.body.querySelector(".as-column-menu-content")).toBeNull();
    expect(el(wrapper, CUSTOM).hasAttribute("aria-haspopup")).toBe(false);

    // The item is back: the trigger returns closed, with no reka tree.
    sort.value = true;
    await settle();
    expect(document.body.querySelector(".as-column-menu-content")).toBeNull();
    expect(rekaTrees(wrapper)).toEqual(NONE);
    expect(triggerAttrs(el(wrapper, CUSTOM))).toMatchObject({
      "aria-expanded": "false",
      "data-open": "false",
    });
  });

  it("JSON cell: a keyboard click keeps focus on the trigger reka mounts", async () => {
    const { wrapper } = setup();
    const closed = el(wrapper, JSON_CELL);
    closed.focus();
    // A keyboard-activated button click (Enter / Space) has `detail: 0`.
    closed.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail: 0 }));
    await settle();
    expect(document.body.querySelector(".as-cell-json-popup")).not.toBeNull();
    // The popover has nothing focusable, so focus stays on the trigger — the
    // new element, not lost with the one the reka tree replaced.
    expect(closed.isConnected).toBe(false);
    expect(document.activeElement).toBe(el(wrapper, JSON_CELL));

    key(document.activeElement!, "Escape");
    await settle();
    expect(document.body.querySelector(".as-cell-json-popup")).toBeNull();
    expect(document.activeElement).toBe(el(wrapper, JSON_CELL));
  });

  it("column menu: the slot's `open` and the letter shortcuts follow the first open", async () => {
    const { wrapper, state } = setup();
    const chevron = () => el(wrapper, `${HEADER} .as-th-chevron`);
    expect(chevron().classList.contains("i-as-chevron-down")).toBe(true);

    el(wrapper, HEADER).click();
    await settle();
    expect(chevron().classList.contains("i-as-chevron-up")).toBe(true);

    window.dispatchEvent(kbd({ key: "a" }));
    await settle();
    expect(state.sorters.value).toEqual([{ field: "name", direction: "asc" }]);
    expect(document.body.querySelector(".as-column-menu-content")).toBeNull();
  });

  it("a custom header cell's own trigger in the column-menu slot opens the menu", async () => {
    const onSort = vi.fn();
    const { wrapper } = setup({ headerCell: customHeaderCell(onSort) });
    const trigger = () => el(wrapper, CUSTOM);
    expect(trigger().getAttribute("aria-haspopup")).toBe("menu");
    expect(trigger().getAttribute("aria-expanded")).toBe("false");

    trigger().click();
    await settle();
    expect(trigger().getAttribute("data-open")).toBe("true");
    const asc = Array.from(
      document.body.querySelectorAll<HTMLElement>(".as-column-menu-item"),
    ).find((i) => i.textContent?.includes("Ascending"));
    expect(asc).toBeDefined();
    key(asc!, "Enter");
    await nextTick();
    expect(onSort).toHaveBeenCalledWith("asc");
  });

  it("a non-button custom trigger opens on Enter, as reka's trigger does", async () => {
    const { wrapper } = setup({ headerCell: customHeaderCell() });
    const closed = el(wrapper, CUSTOM);
    // Focused, so the first open hands focus to the trigger after the comment.
    closed.focus();
    expect(key(closed, "Enter").defaultPrevented).toBe(true);
    await settle();
    expect(document.body.querySelector(".as-column-menu-content")).not.toBeNull();
  });
});

describe("the only action of a row, not available", () => {
  const ROW_BUTTON = "tbody tr:first-child .as-row-actions-btn";
  const menu = () => document.body.querySelector(".as-row-actions-menu");
  const refused = (id = 1) => [
    { ...rows[0], id, $actions: [], $disabledReasons: { block: "Blocked already" } },
    rows[1]!,
  ];

  async function refusedRow() {
    const table = setup();
    table.state.results.value = refused();
    await settle();
    return { ...table, button: el(table.wrapper, ROW_BUTTON) };
  }

  it("says why in a menu at its button, which a click opens and closes", async () => {
    const { wrapper, state, button } = await refusedRow();
    expect(rekaTrees(wrapper)).toEqual(NONE);
    expect(triggerAttrs(button)).toMatchObject({
      "aria-disabled": "true",
      "aria-haspopup": "menu",
      "aria-expanded": "false",
      "aria-label": "Block, Blocked already",
    });
    press(button);
    await settle();
    expect(menu()!.textContent).toBe("BlockBlocked already");
    expect(menu()!.getAttribute("aria-labelledby")).toBe(button.id);
    expect(button.getAttribute("aria-expanded")).toBe("true");
    press(button);
    await settle();
    expect(menu()).toBeNull();
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(state.selectedRows.value).toEqual([]);
  });

  it("a key focuses the reason, and Escape goes back to the button", async () => {
    const { button } = await refusedRow();
    button.focus();
    // What a browser makes of Enter and Space on a button.
    button.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 0 }));
    await settle();
    expect(document.activeElement).toBe(firstItem(".as-row-actions-menu"));
    key(document.activeElement!, "Escape");
    await settle();
    expect(menu()).toBeNull();
    expect(document.activeElement).toBe(button);
  });

  it("closes for another row; the button stays, with its focus, when the action is available", async () => {
    const { wrapper, state, button } = await refusedRow();
    press(button);
    await settle();
    state.results.value = refused(9);
    await settle();
    expect(menu()).toBeNull();
    button.focus();
    press(button);
    await settle();
    expect(menu()).not.toBeNull();
    state.results.value = [{ ...rows[0], id: 9, $actions: ["block"] }, rows[1]!];
    await settle();
    expect(menu()).toBeNull();
    expect(el(wrapper, ROW_BUTTON)).toBe(button);
    expect(button.hasAttribute("aria-haspopup")).toBe(false);
    state.results.value = refused(9);
    await settle();
    expect(menu()).toBeNull();
    expect(el(wrapper, ROW_BUTTON)).toBe(button);
  });
});
