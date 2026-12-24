import { Client, type MetaResponse, type TDbActionInfo } from "@atscript/db-client";
import { defineAnnotatedType, serializeAnnotatedType } from "@atscript/typescript/utils";
import type { RowActionsConfig } from "@atscript/ui-table";
import { vi } from "vitest";
import type { ActionResult } from "../table/types";

// Every kind of action in every place that offers it, for the specs of the Vue and the React table:
// each pair is clicked in a whole table over the real client, and what it did is compared.

type Level = TDbActionInfo["level"];
type Row = Record<string, unknown>;

/** What an action did. */
export interface ActionEffect {
  /** Where the app's `navigate` hook was sent, or the browser without one. */
  went: string[];
  /** The writing requests of the client. */
  sent: string[];
  /** The rows `onInvoke` got. */
  ran: unknown[];
  /** What the table told the app. */
  told: { name: string; ids: unknown[]; kind: string }[];
}

export interface TableProps {
  url: string;
  clientFactory: () => Client;
  rowActions?: RowActionsConfig;
  resolveHref?: (href: string) => string;
  onAction: (action: { name: string }, ids: unknown[], result: ActionResult) => void;
}

interface Kind {
  name: string;
  /** On the server, by level. */
  server?: (level: Level) => Partial<TDbActionInfo>;
  /** Of the app: only for one row. */
  local?: (
    ran: unknown[],
  ) => Omit<NonNullable<RowActionsConfig["extra"]>[number], "name" | "label">;
  /** Asks first. */
  asks?: boolean;
  effect: (level: Level, ids: Row[]) => Partial<ActionEffect> & { kind: ActionResult["kind"] };
}

const link = (row: Row) => `/print/${String(row.id)}`;

const KINDS: Kind[] = [
  {
    name: "a navigate action",
    server: (level) => ({ processor: "navigate", value: level === "row" ? "/act/$1" : "/act" }),
    effect: (level) => ({ kind: "navigate", went: [level === "row" ? "/act/p0" : "/act"] }),
  },
  {
    name: "a navigate action that asks",
    asks: true,
    server: (level) => ({
      processor: "navigate",
      value: level === "row" ? "/act/$1" : "/act",
      promptText: "Sure?",
    }),
    effect: (level) => ({ kind: "navigate", went: [level === "row" ? "/act/p0" : "/act"] }),
  },
  {
    name: "a backend action",
    server: () => ({ processor: "backend", value: "/actions/act" }),
    effect: (level, ids) => {
      const body = { table: undefined, row: { ids: ids[0] }, rows: { ids } }[level];
      return { kind: "backend", sent: [`POST /actions/act ${JSON.stringify(body) ?? ""}`.trim()] };
    },
  },
  {
    name: "a custom action",
    server: () => ({ processor: "custom", value: "" }),
    effect: () => ({ kind: "custom" }),
  },
  {
    name: "remove",
    asks: true,
    effect: () => ({ kind: "remove", sent: ["DELETE ?id=p0"] }),
  },
  {
    name: "a link of the app",
    local: () => ({ href: link }),
    effect: () => ({ kind: "navigate", went: ["/print/p0"] }),
  },
  {
    name: "a link of the app that asks",
    asks: true,
    local: () => ({ href: link, promptText: "Sure?" }),
    effect: () => ({ kind: "navigate", went: ["/print/p0"] }),
  },
  {
    name: "a function of the app",
    local: (ran) => ({ onInvoke: (row) => void ran.push(row.id) }),
    effect: () => ({ kind: "custom", ran: ["p0"] }),
  },
  {
    name: "a link of the app with a function",
    local: (ran) => ({ href: link, onInvoke: (row) => void ran.push(row.id) }),
    effect: () => ({ kind: "custom", ran: ["p0"] }),
  },
];

// Sets a flag of the page, where a browser runs it.
const SCRIPT = "JaVa\nscript:void(window.hacked=1)";

const refused = () => ({ kind: "error" as const });

/** Links whose address is a script: from the data of a row, or of the server. */
const SCRIPT_KINDS: Kind[] = [
  {
    name: "a navigate action",
    server: () => ({ processor: "navigate", value: SCRIPT }),
    effect: refused,
  },
  {
    name: "a navigate action that asks",
    asks: true,
    server: () => ({ processor: "navigate", value: SCRIPT, promptText: "Sure?" }),
    effect: refused,
  },
  { name: "a link of the app", local: () => ({ href: () => SCRIPT }), effect: refused },
  {
    name: "a link of the app that asks",
    asks: true,
    local: () => ({ href: () => SCRIPT, promptText: "Sure?" }),
    effect: refused,
  },
  {
    name: "a link of the app with a function",
    local: (ran) => ({ href: () => SCRIPT, onInvoke: (row) => void ran.push(row.id) }),
    effect: refused,
  },
];

interface Place {
  name: string;
  levels: Level[];
  /** What to use: the action's trigger, or the `…` of its menu. */
  find: string;
  /** With another action beside it. */
  isMenu?: boolean;
  /** The row's main action: only one of the server can be. */
  isMain?: boolean;
  isToolbar?: boolean;
}

const PLACES: Place[] = [
  { name: "the row's button", levels: ["row", "rows"], find: "tbody .as-row-actions-btn" },
  {
    name: "the row's menu",
    levels: ["row", "rows"],
    find: "tbody .as-row-actions-more",
    isMenu: true,
  },
  { name: "a double click on the row", levels: ["row"], find: "tbody tr", isMain: true },
  { name: "Enter on the row", levels: ["row"], find: "tbody tr", isMain: true },
  {
    name: "the toolbar's button",
    levels: ["table", "row", "rows"],
    find: ".as-table-actions-btn",
    isToolbar: true,
  },
  {
    name: "the toolbar's menu",
    levels: ["table", "row", "rows"],
    find: ".as-table-actions-more",
    isMenu: true,
    isToolbar: true,
  },
];

export interface ActionPair {
  props: TableProps;
  /** For the table's `rowDelete`. */
  isRemove: boolean;
  /** The rows that are selected. */
  selected: string[];
  /** Uses the action as a person does. */
  use: (page: HTMLElement, settle: () => Promise<unknown>) => Promise<void>;
  /**
   * The addresses of all links on the page that are scripts, then a click with Ctrl and a middle
   * click on the action where it is offered, with a yes to what it asks.
   */
  look: (page: HTMLElement, settle: () => Promise<unknown>) => Promise<string[]>;
  effect: ActionEffect;
  expected: ActionEffect;
}

const ROWS = [
  { id: "p0", name: "One" },
  { id: "p1", name: "Two" },
];

let tables = 0;

/** The base path of an app without a `navigate` hook: the browser loads what the links show. */
const BASE = "/crm";

function pairOf(
  kind: Kind,
  place: Place,
  level: Level,
  key: string | undefined,
  hasHook: boolean,
): ActionPair {
  const { isMenu = false, isMain = false, isToolbar = false } = place;
  const url = `/db/pairs-${++tables}`;
  const info = { name: "act", label: "Act", level, default: isMain };
  const action = kind.server && { ...info, ...kind.server(level) };
  if (action?.processor === "backend") action.value = url + action.value;
  const other = { name: "other", label: "Other", level, processor: "custom", value: "" };
  const actions = [...(action ? [action] : []), ...(isMenu ? [other] : [])] as TDbActionInfo[];
  const effect: ActionEffect = { went: [], sent: [], ran: [], told: [] };
  const isRemove = !kind.server && !kind.local;

  const client = new Client(url, {
    metaStore: false,
    fetch: vi.fn(async (address: string, init?: RequestInit) => {
      const path = address.slice(url.length);
      const method = init?.method ?? "GET";
      if (method !== "GET")
        effect.sent.push(`${method} ${path} ${(init!.body as string) ?? ""}`.trim());
      const answer =
        path === "/meta" ? metaOf(actions) : method === "GET" ? PAGE : { deletedCount: 1 };
      return Response.json(answer);
    }) as unknown as typeof fetch,
    navigate: hasHook ? (to) => void effect.went.push(to) : undefined,
  });
  if (!hasHook) {
    vi.spyOn(location, "assign").mockImplementation((to) => void effect.went.push(String(to)));
  }

  const ids =
    level === "table"
      ? []
      : (level === "rows" && isToolbar ? ROWS : ROWS.slice(0, 1)).map(({ id }) => ({ id }));
  const { kind: result, ...done } = kind.effect(level, ids);
  const name = isRemove ? "__remove" : "act";
  return {
    isRemove,
    props: {
      url,
      clientFactory: () => client,
      resolveHref: hasHook ? undefined : (href) => BASE + href,
      rowActions: kind.local && {
        extra: [{ name: "act", label: "Act", ...kind.local(effect.ran) }],
      },
      onAction: (one, given, { kind: told }) =>
        void effect.told.push({ name: one.name, ids: given, kind: told }),
    },
    selected: isToolbar ? ids.map(({ id }) => id) : [],
    async use(page, settle) {
      const found = (selector: string, root: ParentNode = page) => {
        const element = root.querySelector<HTMLElement>(selector);
        if (!element) throw new Error(`There is no ${selector} in: ${page.innerHTML}`);
        return element;
      };
      const target = found(place.find);
      if (isMain) {
        clickOn(target);
        if (place.name.startsWith("Enter")) pressOn(found("tbody"), "Enter");
        else target.dispatchEvent(new MouseEvent("dblclick", { bubbles: true, detail: 2 }));
      } else {
        clickOn(target);
      }
      await settle();
      if (isMenu) {
        const label = isRemove ? "Delete" : "Act";
        const item = [...document.querySelectorAll<HTMLElement>("[role=menuitem]")].find((one) =>
          one.textContent!.includes(label),
        );
        if (!item) throw new Error(`There is no item "${label}".`);
        if (key) {
          item.focus();
          pressOn(item, key);
        } else {
          clickOn(item);
        }
        await settle();
      }
      if (!kind.asks) return;
      const { sent, went, told } = effect;
      if (sent.length + went.length + told.length > 0) throw new Error("It did not ask first.");
      const accept = await vi.waitFor(() => found(".as-confirm-dialog-confirm", document));
      clickOn(accept);
      await settle();
    },
    async look(page, settle) {
      if (isMenu) {
        const more = page.querySelector<HTMLElement>(place.find);
        if (!more) throw new Error("There is no menu.");
        clickOn(more);
        await settle();
      }
      const scripts = [...document.querySelectorAll("a[href]")]
        .map((link) => link.getAttribute("href")!)
        .filter((href) => /^\s*j\s*a\s*v\s*a\s*s\s*c\s*r\s*i\s*p\s*t\s*:/i.test(href));
      const offered = [...document.querySelectorAll<HTMLElement>("[role=menuitem]")].find((one) =>
        one.textContent!.includes("Act"),
      );
      const button = !isMenu && !isMain && page.querySelector<HTMLElement>(place.find);
      const target = button || offered;
      if (!target) return scripts;
      target.dispatchEvent(
        new MouseEvent("auxclick", { bubbles: true, cancelable: true, button: 1 }),
      );
      await settle();
      clickOn(target, { ctrlKey: true });
      await settle();
      const accept = document.querySelector<HTMLElement>(".as-confirm-dialog-confirm");
      if (accept) clickOn(accept);
      await settle();
      return scripts;
    },
    effect,
    expected: {
      went: [],
      sent: [],
      ran: [],
      ...done,
      ...(!hasHook && { went: done.went!.map((to) => BASE + to) }),
      told: [{ name, ids, kind: result }],
    },
  };
}

/** The events of a mouse, in their order. */
function clickOn(element: HTMLElement, keys: MouseEventInit = {}): void {
  const init = { bubbles: true, cancelable: true, button: 0, detail: 1, ...keys };
  element.dispatchEvent(new PointerEvent("pointerdown", init));
  element.dispatchEvent(new MouseEvent("mousedown", init));
  element.dispatchEvent(new PointerEvent("pointerup", init));
  element.dispatchEvent(new MouseEvent("mouseup", init));
  element.dispatchEvent(new MouseEvent("click", init));
}

function pressOn(element: HTMLElement, key: string): void {
  element.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
}

const PAGE = { data: ROWS, count: 2, page: 1, itemsPerPage: 10, pages: 1 };

function metaOf(actions: TDbActionInfo[]): MetaResponse {
  const type = defineAnnotatedType("object");
  for (const name of ["id", "name"]) {
    type.prop(name, defineAnnotatedType().designType("string").$type);
  }
  return {
    type: serializeAnnotatedType(type.$type),
    fields: { name: { sortable: true, filterable: true } },
    primaryKeys: ["id"],
    preferredId: ["id"],
    crud: { query: [], pages: [], one: [], remove: [] },
    actions,
    searchable: false,
    vectorSearchable: false,
    searchIndexes: [],
    relations: [],
  } as unknown as MetaResponse;
}

const OF = { table: "the table", row: "a row", rows: "rows" };

const isLink = (kind: Kind) => kind.effect("row", []).went !== undefined;

/**
 * All pairs there are, with the name of each: an action of the app and `remove` are for one row, and
 * never its main action. Without the app's `navigate` hook those of the links.
 */
export const actionPairs = (hasHook = true) =>
  pairsOf(
    KINDS.filter((kind) => hasHook || isLink(kind)),
    hasHook,
  );

/** The pairs of the links whose address is a script. */
export const scriptPairs = () => pairsOf(SCRIPT_KINDS, true).filter(({ key }) => !key);

function pairsOf(kinds: Kind[], hasHook: boolean) {
  return kinds.flatMap((kind) =>
    PLACES.filter((place) => kind.server || !place.isMain).flatMap((place) =>
      place.levels
        .filter((level) => kind.server || level === "row")
        .flatMap((level) =>
          (place.isMenu ? [undefined, "Enter", " "] : [undefined]).map((key) => ({
            name:
              `${kind.name} of ${OF[level]}, in ${place.name}` +
              (key ? `, with ${key === " " ? "Space" : key}` : "") +
              (hasHook ? "" : ", without a router"),
            key,
            open: () => pairOf(kind, place, level, key, hasHook),
          })),
        ),
    ),
  );
}
