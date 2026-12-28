import { stableValueKey, type ColumnDef, type TotalFn, type UiT } from "@atscript/ui";
import {
  getColumnWidth,
  isActionDisabled,
  isLinkTrigger,
  rowsLabel,
  totalKey,
  type ColumnWidthsMap,
  type GroupStep,
  type SelectionQuery,
  type TTableActionInfo,
} from "@atscript/ui-table";
import type { Uniquery } from "@uniqu/core";
import {
  ageOf,
  DEVICE_ONLY,
  isByLoss,
  isSince,
  oldestOf,
  passAge,
  shownError,
  type DataAge,
} from "../../network";
import { computed } from "../../reactivity";
import { isDeadLink, resolveRowActions } from "../resolve-row-actions";
import { isStrayClick } from "../row-clicks";
import { rowsHostOf } from "../rows-host";
import { createNavigateGestures } from "../trigger-action";
import type { ReactiveTableState } from "../types";
import type { FailedGroupsRow, GroupRow } from "./groups";
import { toError, type RequestShare } from "./request-share";
import type { Round } from "./rounds";
import type { GroupingTexts } from "./texts";

type Row = Record<string, unknown>;

/** The single rows below the groups of the last level. */
export interface SingleRowsOptions {
  /** How many a group shows at once; the rest has a page or a dialog. Default 5. */
  limit?: number | undefined;
  /**
   * The columns whose texts stand below the name of the group, in this order. Default: the first
   * four the table shows, without those of the totals and of the groups.
   */
  fields?: readonly string[] | undefined;
}

/** What a single row says of itself: the text of one column. */
export interface RowFact {
  path: string;
  label: string;
  /** Empty: the row has nothing there. */
  text: string;
  column: ColumnDef;
}

/** Where a row of a group stands. */
interface InGroup {
  key: string;
  /** One deeper than the group. */
  level: number;
  /** Of the group. */
  path: readonly GroupStep[];
  parentKey: string;
  /** The text of the group: `Germany / Online`. */
  parents: string;
}

/** A single row, below its group. */
export interface SingleRow extends InGroup {
  kind: "row";
  /** As the server gave it: the columns the table shows, the facts and the fields of the totals. */
  row: Row;
  /** Its place among the rows of the group, from 0. */
  index: number;
  facts: RowFact[];
  /**
   * In the order of `totals`: its own value below a sum, an average, a minimum and a maximum; empty
   * below a count.
   */
  cells: { key: string; text: string }[];
  /**
   * What a click on it does (`openRow`): `"link"` goes to `href`, `"action"` runs an action or tells
   * the app. `undefined`: nothing.
   */
  opens: "link" | "action" | undefined;
  href: string | undefined;
  /** It is from before the last change; the new ones are on their way. */
  outdated: boolean;
}

/** Below the rows of a group: there are more than those, or none at all any more. */
export interface AllRowsRow extends InGroup {
  kind: "rows";
  /** How many stand above it. */
  shown: number;
  /** How many the group has; `undefined`: the server does not tell. */
  count: number | undefined;
}

interface Load {
  signature: string;
  silent: boolean;
  abort: AbortController;
}
/** The rows of one group. */
interface Page {
  path: readonly GroupStep[];
  rows: readonly Row[];
  count: number | undefined;
  signature: string | undefined;
  /** What `rows` are, whenever they were asked for; `undefined`: there are none. */
  place: string | undefined;
  age: DataAge | undefined;
  error: Error | null;
  load: Load | undefined;
}
interface Loaded {
  data: readonly Row[];
  count: number | undefined;
}

const DEFAULT_LIMIT = 5;
const FACTS = 4;
/** Those that say a value of a row, not something about several. */
const OF_ONE_ROW = new Set<TotalFn>(["sum", "avg", "min", "max"]);

export interface SingleRowsSource {
  options: () => SingleRowsOptions | null | undefined;
  share: RequestShare;
  texts: GroupingTexts;
  round: () => Round | null;
  /** The rows of a group, as the round has them. */
  queryOf: (path: readonly GroupStep[]) => SelectionQuery;
  /** An answer is there. */
  landed: () => void;
}

/** What {@link createTableGroups} shows below the groups of its last level. Plain, but for `plan`. */
export interface SingleRows {
  /** What the rows are loaded with, as text; empty: none are shown. Reactive. */
  key: () => string;
  isOpen: (key: string) => boolean;
  /** Gives whether it is open now. */
  toggle: (key: string) => boolean;
  closeAll: () => void;
  /** Loads the rows of an open group, if they are missing or old. */
  need: (key: string, path: readonly GroupStep[]) => void;
  /** The user waits for the rows of an open group. */
  isLoading: (key: string) => boolean;
  /** How old the rows below the open groups are. */
  age: () => DataAge | undefined;
  /** Something is under way. */
  isBusy: () => boolean;
  /** Asks again for the rows that could not be loaded. */
  retry: (key: string) => boolean;
  rowsOf: (group: GroupRow) => (SingleRow | AllRowsRow | FailedGroupsRow)[];
  /** "DE: 5 of 132 rows", once they are there. */
  message: (key: string) => string;
  /** Takes away the rows of closed groups that are old, and those `isShown` does not know. */
  sweep: (isShown: (key: string) => boolean) => void;
  /** Cancels what is under way for a round before. */
  cancelOld: () => void;
  /** Cancels what is under way. */
  drop: () => void;
  openRow: (row: SingleRow, event: KeyboardEvent | MouseEvent) => void;
}

export function createSingleRows(state: ReactiveTableState, source: SingleRowsSource): SingleRows {
  const { share, texts } = source;
  const host = rowsHostOf(state)!;
  const pages = new Map<string, Page>();
  const open = new Set<string>();

  const plan = computed(() => {
    const own = source.options();
    const grouping = state.grouping.value;
    const all = state.allColumns.value;
    if (!own || !grouping || all.length === 0) return null;
    const { by, totals } = grouping;
    const columnOf = (path: string) => all.find((column) => column.path === path);
    const isSaid = new Set([
      ...totals.filter(({ fn }) => OF_ONE_ROW.has(fn)).map(({ field }) => field),
      ...by.filter(({ period }) => !period).map(({ field }) => field),
    ]);
    const shown = state.columns.value;
    const others = shown.filter(({ path }) => !isSaid.has(path)).slice(0, FACTS);
    const facts = own.fields
      ? own.fields.flatMap((path) => columnOf(path) ?? [])
      : others.length > 0
        ? others
        : shown.slice(0, 1);
    const cells = totals.map((total) => ({
      key: totalKey(total),
      column: OF_ONE_ROW.has(total.fn) ? columnOf(total.field) : undefined,
    }));
    const columns = new Set([...shown, ...facts, ...cells.flatMap(({ column }) => column ?? [])]);
    const { controls } = state.buildQuery({
      columnPaths: [...columns].map(({ path }) => path),
      // Whether a row allows its default action.
      includeActions: state.actions.default.row !== undefined,
    });
    // The search of the round counts, as for the numbers: a text being typed waits.
    const asked = Object.fromEntries(
      Object.entries(controls ?? {}).filter(([name]) => !name.startsWith("$search")),
    );
    const limit = Math.max(1, Math.trunc(own.limit ?? DEFAULT_LIMIT));
    return {
      limit,
      facts,
      cells,
      columns: [...columns],
      controls: asked,
      // The order of `$sort` counts, that of other keys does not.
      key: [limit, Object.keys(asked.$sort ?? {}), stableValueKey(asked)].join(" "),
    };
  });

  function signatureOf(
    path: readonly GroupStep[],
    of: "signature" | "scopeKey" = "signature",
  ): string | undefined {
    const round = source.round();
    if (!round || !plan.value) return undefined;
    const clock = path.some((step) => step.period) ? round.clockKey : "";
    return [round[of], clock, plan.value.key].join(" ");
  }
  const isOld = (page: Page) => page.signature !== signatureOf(page.path);
  /** A silent refresh shows where there are no rows yet that could stay. */
  const isQuiet = (page: Page) =>
    !!source.round()?.silent && page.signature !== undefined && !page.error;
  /** Whether the user waits for the rows of a group. */
  const isOutdated = (page: Page) => isOld(page) && !isQuiet(page);

  function cancel(page: Page): void {
    page.load?.abort.abort();
    page.load = undefined;
  }

  function askFor({ filter, search, index }: SelectionQuery, signal: AbortSignal, silent: boolean) {
    const { limit, controls } = plan.value!;
    // One more than are shown: a line "All 6 rows" would take the place of the sixth.
    const size = limit + 1;
    const name = index ? `$search:${index}` : "$search";
    const query = {
      ...(filter && { filter }),
      controls: { ...controls, ...(search && { [name]: search }) },
    } as Uniquery;
    return share.ask<Loaded>(query as { controls: object }, {
      epoch: source.round()!.epoch,
      silent,
      lane: share.open,
      signal,
      page: {
        size,
        async load(options) {
          const page = await state.fetchPage(query, 1, size, options);
          return passAge(page, { data: page.data, count: page.more ? undefined : page.count });
        },
      },
    });
  }

  async function load(page: Page, signature: string): Promise<void> {
    cancel(page);
    const silent = isQuiet(page);
    const mine: Load = { signature, silent, abort: new AbortController() };
    const place = signatureOf(page.path, "scopeKey");
    page.load = mine;
    try {
      const found = await askFor(source.queryOf(page.path), mine.abort.signal, silent);
      if (page.load !== mine) return;
      void state.loadValueTexts(plan.value?.columns ?? [], found.data);
      const age = ageOf(found);
      Object.assign(page, { rows: found.data, count: found.count, error: null, place, age });
    } catch (error) {
      if (page.load !== mine) return;
      if (isByLoss(error) && page.place === place) {
        Object.assign(page, { error: null, age: page.age && { ...page.age, isOld: true } });
      } else if (!silent) {
        // After a silent refresh that failed the rows stay.
        const none = { rows: [], count: undefined, place: undefined, age: undefined };
        Object.assign(page, { ...none, error: shownError(toError(error), texts.t) });
      }
    }
    Object.assign(page, { signature, load: undefined });
    source.landed();
  }

  /** The default action of a row, as a double click on it in a table of its own runs it. */
  function defaultOf(row: Row): { action: TTableActionInfo; href: string | undefined } | undefined {
    const { default: action } = resolveRowActions(state, row, { withRows: false });
    if (!action || isActionDisabled(action)) return undefined;
    const href = state.askApp("href", () => state.actions.href(action, { row }), undefined);
    return isDeadLink(action, href) ? undefined : { action, href };
  }
  function wayOf(row: Row): Pick<SingleRow, "opens" | "href"> {
    if (host.hasMainActionListener()) return { opens: "action", href: undefined };
    const own = defaultOf(row);
    if (!own) return { opens: undefined, href: undefined };
    return isLinkTrigger(own.action, own.href)
      ? { opens: "link", href: own.href }
      : { opens: "action", href: undefined };
  }

  /** Those to show; all of them where only one would be left out. */
  function shownOf({ rows, count }: Page): readonly Row[] {
    const { limit } = plan.value!;
    const isAll = rows.length <= limit || (count !== undefined && count <= rows.length);
    return isAll ? rows : rows.slice(0, limit);
  }

  return {
    key: () => plan.value?.key ?? "",
    isOpen: (key) => plan.value !== null && open.has(key),
    toggle(key) {
      if (open.delete(key)) return false;
      open.add(key);
      return true;
    },
    closeAll: () => open.clear(),
    need(key, path) {
      const signature = signatureOf(path);
      if (signature === undefined) return;
      let page = pages.get(key);
      if (!page) {
        page = {
          path,
          rows: [],
          count: undefined,
          signature: undefined,
          place: undefined,
          age: undefined,
          error: null,
          load: undefined,
        };
        pages.set(key, page);
      }
      if (page.signature === signature || page.load?.signature === signature) return;
      const { since } = source.round()!;
      const isRead = page.error
        ? since === DEVICE_ONLY && !page.load && page.signature !== undefined
        : page.place === signatureOf(path, "scopeKey") && isSince(page.age, since);
      if (isRead) {
        cancel(page);
        page.signature = signature;
      } else void load(page, signature);
    },
    isLoading(key) {
      const page = pages.get(key);
      return !page || isOutdated(page);
    },
    age: () => oldestOf([...pages].map(([key, page]) => (open.has(key) ? page.age : undefined))),
    isBusy: () => [...pages.values()].some((page) => page.load),
    retry(key) {
      const page = pages.get(key);
      if (!page?.error || page.load) return false;
      Object.assign(page, { signature: undefined, error: null });
      return true;
    },
    rowsOf(group) {
      const page = pages.get(group.key);
      if (!page || !plan.value) return [];
      const { facts, cells } = plan.value;
      const place = {
        level: group.level + 1,
        path: group.path,
        parentKey: group.key,
        parents: group.pathText,
      };
      if (page.error) {
        const key = `${group.key} failed`;
        return [{ kind: "failed", of: "rows", key, ...place, error: page.error }];
      }
      // Its first rows are on their way.
      if (page.signature === undefined) return [];
      const shown = shownOf(page);
      const outdated = isOutdated(page);
      const out: (SingleRow | AllRowsRow)[] = shown.map((row, index) => ({
        kind: "row",
        key: `${group.key} ${index}`,
        ...place,
        row,
        index,
        facts: facts.map((column) => ({
          path: column.path,
          label: column.label || column.path,
          text: state.cellText(row, column),
          column,
        })),
        cells: cells.map(({ key, column }) => ({
          key,
          text: column ? state.cellText(row, column) : "",
        })),
        ...wayOf(row),
        outdated,
      }));
      if (shown.length === 0 || shown.length < page.rows.length) {
        const { count } = page;
        out.push({ kind: "rows", key: `${group.key} rows`, ...place, shown: shown.length, count });
      }
      return out;
    },
    message(key) {
      const page = pages.get(key);
      if (!page || !plan.value || page.error || isOld(page)) return "";
      const group = texts.path(page.path);
      const shown = shownOf(page).length;
      const isFirst = shown < page.rows.length;
      if (isFirst && page.count !== undefined) {
        const rows = rowsLabel(page.count, texts.t);
        return texts.t("UI_GROUP_ROWS_OPENED_FIRST", { group, shown, rows });
      }
      const rows =
        shown === 0
          ? texts.t("UI_GROUP_ROWS_NONE")
          : isFirst
            ? firstText(shown, texts.t)
            : rowsLabel(shown, texts.t);
      return texts.t("UI_GROUP_ROWS_OPENED", { group, rows });
    },
    sweep(isShown) {
      for (const [key, page] of pages) {
        if (plan.value && open.has(key) && isShown(key)) continue;
        cancel(page);
        if (isOld(page)) pages.delete(key);
      }
    },
    cancelOld() {
      for (const page of pages.values()) {
        if (page.load && page.load.signature !== signatureOf(page.path)) cancel(page);
      }
    },
    drop() {
      for (const page of pages.values()) cancel(page);
    },
    openRow({ row, index }, event) {
      if (event.type === "dblclick") {
        // The clicks on its link or button have run it, and a double click that began elsewhere is
        // not meant for it.
        const target = event.target as Element | null;
        if (target?.closest?.("a, button") || isStrayClick(event as MouseEvent)) return;
      } else if (!host.hasMainActionListener()) {
        const own = defaultOf(row);
        const gestures = createNavigateGestures(state, () => ({ row }));
        if (own) gestures.onTriggerClick(own.action, own.href, event as MouseEvent);
        return;
      }
      host.runMainAction(row, index, event);
    },
  };
}

/** The first rows of a group whose rows were not counted. */
const firstText = (shown: number, t: UiT): string =>
  t(shown === 1 ? "UI_GROUP_ROWS_FIRST_UNKNOWN_ONE" : "UI_GROUP_ROWS_FIRST_UNKNOWN", { shown });

/** What the line below the first rows says; `isWay`: it leads to all of them. */
export function allRowsText({ shown, count }: AllRowsRow, isWay: boolean, t: UiT): string {
  if (shown === 0) return t("UI_GROUP_ROWS_NONE");
  if (count === undefined) {
    return isWay ? t("UI_GROUP_ROWS_ALL_UNKNOWN") : firstText(shown, t);
  }
  const rows = rowsLabel(count, t);
  return isWay ? t("UI_GROUP_ROWS_ALL", { rows }) : t("UI_GROUP_ROWS_FIRST", { shown, rows });
}

const PX_PER_EM = 13;
/**
 * The widths of the facts beside each other, as grid columns: they share the room as the columns of
 * the table would, and stand below each other in all groups.
 */
export function factTracks(facts: readonly RowFact[], widths: ColumnWidthsMap): string {
  return facts
    .map(({ path, column }) => {
      const width = widths[path]?.w ?? getColumnWidth(column);
      const size = Number.parseFloat(width) / (width.endsWith("px") ? PX_PER_EM : 1);
      return `minmax(0, ${size > 0 ? Number(size.toFixed(2)) : 15}fr)`;
    })
    .join(" ");
}
