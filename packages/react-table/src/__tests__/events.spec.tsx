import { StrictMode, type SyntheticEvent } from "react";
import { DropdownMenu } from "radix-ui";
import type { MetaResponse } from "@atscript/ui";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  AsTable,
  AsTableActions,
  AsTableRoot,
  createDefaultCellTypes,
  useAsActionItem,
  type RowActionsConfig,
} from "../index";
import { click, press, render, settle } from "./helpers";
import { products, server } from "./server";

const types = createDefaultCellTypes();

/** Records the events an app hears of, as the types say them: React's. */
async function page(rowActions: RowActionsConfig, withMainAction = false) {
  const { url, clientFactory } = server();
  const heard: string[] = [];
  const hear = (event: SyntheticEvent | undefined) =>
    void heard.push(event?.nativeEvent ? event.type : "not React's");
  const view = await render(
    <AsTableRoot
      url={url}
      clientFactory={clientFactory}
      limit={5}
      types={types}
      rowActions={rowActions}
      onAction={(_action, _ids, _result, event) => hear(event)}
      onMainAction={withMainAction ? (_row, _index, event) => hear(event) : undefined}
    >
      <AsTableActions />
      <AsTable rowActionsColumn="last" />
    </AsTableRoot>,
  );
  return { ...view, heard };
}

const extra = (...names: string[]): RowActionsConfig => ({
  extra: names.map((name) => ({ name, label: name, onInvoke: vi.fn() })),
});

it("an action tells of React's event: from a button, from a menu by mouse and by key", async () => {
  const one = await page(extra("open"));
  await click(one.container.querySelector("tbody .as-row-actions-btn"));
  expect(one.heard).toEqual(["click"]);
  one.unmount();

  const two = await page(extra("open", "print"));
  for (const run of [
    (item: Element) => click(item),
    (item: Element) => {
      (item as HTMLElement).focus();
      press(item, "Enter");
      return settle();
    },
  ]) {
    await click(two.container.querySelector("tbody .as-row-actions-more"));
    await run(document.querySelector("[role=menuitem]")!);
  }
  expect(two.heard).toEqual(["click", "click"]);
});

it("a row that is opened tells of React's event: a double click and Enter", async () => {
  const { container, heard } = await page({}, true);
  const row = container.querySelector("tbody tr")!;
  row.dispatchEvent(new MouseEvent("dblclick", { bubbles: true, detail: 2 }));
  await settle();
  press(container.querySelector("tbody")!, "Enter");
  await settle();
  expect(heard).toEqual(["dblclick", "keydown"]);
});

// WHY: Radix does not choose an item whose click has its default prevented by then. Ours was, so that
// the browser does not follow the link: the menu stayed open, and nothing ran.
describe("an action that is a link, in a menu", () => {
  const action = (name: string, more: object = {}) => ({
    name,
    label: name,
    level: "row",
    processor: "navigate",
    value: `/${name}/$1`,
    ...more,
  });
  const ACTIONS = [
    action("show"),
    action("sure", { promptText: "Sure?" }),
    action("print"),
  ] as unknown as MetaResponse["actions"];

  /** The menu of the first row, or that of the toolbar for it. */
  async function menu(where: string, strict = false) {
    const { url, meta, pages } = server(products(2), ACTIONS);
    const went = vi.fn(async () => ({ ok: true }));
    const clientFactory = (() => ({ meta, pages, action: went })) as never;
    const table = (
      <AsTableRoot
        url={url}
        clientFactory={clientFactory}
        types={types}
        rowValueFn={(row) => row.id}
        defaultSelectedRows={where === "toolbar" ? ["p0"] : []}
      >
        <AsTableActions />
        <AsTable rowActionsColumn="last" />
      </AsTableRoot>
    );
    const { container } = await render(strict ? <StrictMode>{table}</StrictMode> : table);
    await click(container.querySelector(MORE[where]!));
    const item = (name: string) =>
      [...document.querySelectorAll<HTMLElement>("[role=menuitem]")].find((one) =>
        one.textContent!.includes(name),
      )!;
    return { went, item, isOpen: () => document.querySelector("[role=menu]") !== null };
  }
  const MORE: Record<string, string> = {
    row: "tbody .as-row-actions-more",
    toolbar: ".as-table-actions-more",
  };

  /** Whether the browser would follow the link of a click. */
  async function clickOn(item: HTMLElement, keys: MouseEventInit = {}) {
    let follows = false;
    // The last to hear of it: happy-dom does not follow a link.
    window.addEventListener("click", (event) => (follows = !event.defaultPrevented), {
      once: true,
    });
    const init = { bubbles: true, cancelable: true, ...keys };
    item.dispatchEvent(new PointerEvent("pointerdown", init));
    item.dispatchEvent(new MouseEvent("click", init));
    await settle();
    return follows;
  }
  async function pressOn(item: HTMLElement, key: string) {
    let follows = false;
    window.addEventListener("click", (event) => (follows = !event.defaultPrevented), {
      once: true,
    });
    item.focus();
    press(item, key);
    await settle();
    return follows;
  }
  afterEach(() => vi.restoreAllMocks());

  describe.each(["row", "toolbar"])("%s", (where) => {
    it.each([
      ["a click", false, (item: HTMLElement) => clickOn(item)],
      ["a click, in StrictMode", true, (item: HTMLElement) => clickOn(item)],
      ["Enter", false, (item: HTMLElement) => pressOn(item, "Enter")],
      ["Space", false, (item: HTMLElement) => pressOn(item, " ")],
    ])("%s runs it once, and the browser does not go there itself", async (_, strict, choose) => {
      const { went, item, isOpen } = await menu(where, strict);
      expect([item("show").tagName, item("show").getAttribute("href")]).toEqual(["A", "/show/p0"]);
      expect(await choose(item("show"))).toBe(false);
      expect(went).toHaveBeenCalledTimes(1);
      expect(went.mock.calls[0]).toEqual(expect.arrayContaining(["show"]));
      expect(isOpen()).toBe(false);
    });

    it.each([{ ctrlKey: true }, { metaKey: true }, { shiftKey: true }])(
      "a click with %o is the browser's, and closes the menu",
      async (keys) => {
        const { went, item, isOpen } = await menu(where);
        expect(await clickOn(item("show"), keys)).toBe(true);
        expect(went).not.toHaveBeenCalled();
        expect(isOpen()).toBe(false);
      },
    );

    it("a middle click is the browser's", async () => {
      const { went, item } = await menu(where);
      const middle = new MouseEvent("auxclick", { bubbles: true, cancelable: true, button: 1 });
      item("show").dispatchEvent(middle);
      await settle();
      expect(middle.defaultPrevented).toBe(false);
      expect(went).not.toHaveBeenCalled();
    });

    it("one that asks first is no link, and goes there when the answer is yes", async () => {
      const { went, item, isOpen } = await menu(where);
      expect(item("sure").tagName).toBe("DIV");
      await clickOn(item("sure"));
      expect(isOpen()).toBe(false);
      const accept = await vi.waitFor(() => {
        const found = document.querySelector(".as-confirm-dialog-confirm");
        expect(found).not.toBeNull();
        return found;
      });
      expect(went).not.toHaveBeenCalled();
      await click(accept);
      expect(went).toHaveBeenCalledTimes(1);
    });
  });

  it("in a menu of the app's own, made with `useAsActionItem`", async () => {
    const chosen = vi.fn();
    const onNewTab = vi.fn();
    function Item({ name, disabledReason }: { name: string; disabledReason?: string }) {
      const { isLink, itemProps, onSelect } = useAsActionItem({
        action: action(name, { disabledReason }) as never,
        href: disabledReason ? undefined : `/${name}/1`,
        onSelect: (one, event) => chosen(one.name, event?.type),
        onNewTab,
      });
      const Element = isLink ? "a" : "div";
      return (
        <DropdownMenu.Item asChild onSelect={onSelect}>
          <Element {...(itemProps as object)}>{name}</Element>
        </DropdownMenu.Item>
      );
    }
    const onOpenChange = vi.fn();
    await render(
      <DropdownMenu.Root open modal={false} onOpenChange={onOpenChange}>
        <DropdownMenu.Trigger />
        <DropdownMenu.Portal>
          <DropdownMenu.Content>
            <Item name="show" />
            <Item name="closed" disabledReason="Closed" />
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>,
    );
    const [show, closed] = document.querySelectorAll<HTMLElement>("[role=menuitem]");
    await clickOn(closed!);
    expect(chosen).not.toHaveBeenCalled();
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(await clickOn(show!)).toBe(false);
    expect(chosen.mock.calls).toEqual([["show", "click"]]);
    expect(onOpenChange.mock.calls).toEqual([[false]]);
    expect(onNewTab).not.toHaveBeenCalled();
  });
});
