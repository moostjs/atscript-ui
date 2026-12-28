import {
  codeOf,
  fillHref,
  isPickerDeclined,
  readsField,
  valueHelpRowText,
  valueHelpSource,
  type ColumnDef,
  type ResolvedValueHelp,
  type UiTexts,
  type ValueHelpInfo,
} from "@atscript/ui";
import { DEV, factFields, getCellValue, recordFacts, type Fact } from "@atscript/ui-table";
import type { ClientLike } from "@atscript/db-client";
import { isSafeLink } from "../link-kind";
import {
  computed,
  effectScope,
  shallowReactive,
  shallowRef,
  watch,
  type ComputedRef,
  type ShallowRef,
} from "../reactivity";
import { learn, shownError } from "../network";
import { followLink } from "./follow-link";
import { toError } from "./grouping/request-share";
import type { ReactiveTableState } from "./types";

/** The quick view of one column, written out. Plain data, but for `href` as a function. */
export interface QuickViewSettings {
  /**
   * The fields of the record to show, in this order. Default: those its model marks with
   * `@ui.dict.attr`.
   */
  fields?: readonly string[] | undefined;
  /**
   * The address of the record's page: a text with `$1` in the place of the key (`"/customers/$1"`,
   * as in a navigate action of the server), or a function of the key.
   */
  href?: string | ((key: any) => string | null | undefined) | undefined;
  /**
   * What the name in the cell opens: `"view"` (default) the quick view; `"link"` the page at `href`,
   * with a small button for the quick view beside the name.
   */
  name?: "view" | "link" | undefined;
  /** Also opens when the mouse rests on the name. */
  hover?: boolean | undefined;
}

/**
 * The quick view of a column: `true` for what the model marks, a list of fields, or
 * {@link QuickViewSettings}. `null` and `false` are "none".
 */
export type QuickViewEntry = boolean | readonly string[] | QuickViewSettings | null | undefined;

/**
 * The columns whose cells open a quick view of the record they name (`quickView` of `<AsTable>` /
 * `<AsWindowTable>`), by column path. A column takes part when its values are keys of other records:
 * `@db.rel.FK` or `@ui.valueHelp`.
 */
export type QuickViewMap = { readonly [path: string]: QuickViewEntry };

/** The page of the record. */
export interface QuickViewLink {
  /** What an `<a>` shows and the browser opens. */
  href: string;
  /** `"Open customer"`. */
  text: string;
}

/** What a quick view shows now. */
export interface QuickViewContent {
  /** Another one each time it opens for another name. */
  id: number;
  /** The row and the column of the name that opened it. */
  row: Record<string, unknown>;
  column: ColumnDef;
  /** The element that opened it: the window goes beside it, and gives the focus back to it. */
  anchor: HTMLElement | undefined;
  /** It came by the mouse alone, and goes with it. */
  byHover: boolean;
  /**
   * `"wait"` for the first moment, when nothing says that it loads; `"loading"`; `"ready"`;
   * `"none"`: there is no such record, or the user may not read it; `"failed"`: ask again (`retry`).
   */
  phase: "wait" | "loading" | "ready" | "none" | "failed";
  /** Of `"failed"`. Its `name` is `"OfflineError"` when the server did not answer. */
  error: Error | undefined;
  /** The name of the record. */
  title: string;
  /** The line below the name; `null` while the record is not there, `undefined` for none. */
  description: string | null | undefined;
  /** The facts; each `text` is `undefined` while the record is not there. */
  facts: Fact[];
  /** The fields read of the record. */
  record: Record<string, unknown> | undefined;
  /** The record's page, by the `href` of the column. */
  link: QuickViewLink | undefined;
}

/** How {@link QuickView.open} opens. */
export interface OpenQuickViewOptions {
  /** The element that opens it. */
  anchor?: HTMLElement | undefined;
  /** By the mouse alone: the window takes no focus, and goes with the mouse. */
  byHover?: boolean | undefined;
}

/** The quick view of a table: one record at a time. */
export interface QuickView {
  /** What it shows; `null` while it is closed. */
  content: ComputedRef<QuickViewContent | null>;
  /**
   * Shows the record that `column` of `row` names. An open one changes to it. Opened again for the
   * same name it stays, now also without the mouse.
   */
  open: (row: Record<string, unknown>, column: ColumnDef, options?: OpenQuickViewOptions) => void;
  close: () => void;
  /** Reads the record again, after `"failed"`. */
  retry: () => void;
  /**
   * A click on a link to the page of the record: a plain one goes there as an action of the table
   * does (the client's `navigate`), any other is the browser's.
   */
  follow: (event: MouseEvent, row?: Record<string, unknown>, column?: ColumnDef) => void;
  /**
   * Whether the cells of `column` offer a quick view: it is set for it, its values are keys, and
   * the user may read something of the records. Reactive.
   */
  offers: (column: ColumnDef) => boolean;
  /** Whether it is open for the name in `column` of `row`: `aria-expanded` of its button. Reactive. */
  isOpenAt: (row: Record<string, unknown>, column: Pick<ColumnDef, "path">) => boolean;
  /** The page of the record that `column` of `row` names. Reactive. */
  linkOf: (row: Record<string, unknown>, column: ColumnDef) => QuickViewLink | undefined;
  /** The settings of `column`; empty ones for a column without. Reactive. */
  settingsOf: (column: Pick<ColumnDef, "path">) => QuickViewSettings;
}

/** Until here nothing says that it loads: most answers are there before. */
const QUIET_MS = 150;
/** What says that it loads stays at least this long: no flash. */
const LOADING_MS = 300;

const NOTHING: QuickViewSettings = Object.freeze({});

/** One form for all that a column may have. `undefined`: no quick view. */
export function quickViewSettings(entry: QuickViewEntry): QuickViewSettings | undefined {
  if (!entry) return undefined;
  if (entry === true) return NOTHING;
  return Array.isArray(entry)
    ? { fields: entry as readonly string[] }
    : (entry as QuickViewSettings);
}

/** What the `/meta` of a dictionary said: `"refused"`, or `"unknown"` when it could not be asked. */
type Target = ResolvedValueHelp | "refused" | "unknown";

interface Opened {
  id: number;
  row: Record<string, unknown>;
  column: ColumnDef;
  value: unknown;
  anchor: HTMLElement | undefined;
}

/**
 * The quick view of the table of `state`: what it shows, loading, and what the cells ask. Nothing
 * runs before it opens. The same one for each caller ({@link quickViewOf}).
 */
function createQuickView(
  state: ReactiveTableState,
  texts: UiTexts,
  client: () => ClientLike | undefined,
): QuickView {
  const opened = shallowRef<Opened | null>(null);
  const byHover = shallowRef(false);
  const phase = shallowRef<QuickViewContent["phase"]>("wait");
  const failure = shallowRef<Error>();
  const record = shallowRef<Record<string, unknown>>();
  const sourceOptions = { texts, clientFactory: state.clientFactory };

  // ── What the user may see ────────────────────────────────

  const targets = new WeakMap<ValueHelpInfo, ShallowRef<Target | undefined>>();
  /** The columns whose records the server refused: their names are plain from the next rows on. */
  const refused = shallowReactive(new Set<string>());

  function targetOf(info: ValueHelpInfo): ShallowRef<Target | undefined> {
    let target = targets.get(info);
    if (!target) targets.set(info, (target = shallowRef()));
    return target;
  }

  async function resolveTarget(info: ValueHelpInfo): Promise<ResolvedValueHelp> {
    const target = targetOf(info);
    try {
      const resolved = await learn(valueHelpSource(info, sourceOptions).resolve(), {
        isOther: true,
      });
      target.value = resolved;
      return resolved;
    } catch (error) {
      if (typeof target.value !== "object") {
        target.value = isRefusal(error) ? "refused" : "unknown";
      }
      throw error;
    }
  }

  const asked = new WeakSet<ValueHelpInfo>();

  const settingsOf: QuickView["settingsOf"] = ({ path }) =>
    quickViewSettings(state.quickViewMap.value?.[path]) ?? NOTHING;

  function offers(column: ColumnDef): boolean {
    const info = column.valueHelpInfo;
    const settings = quickViewSettings(state.quickViewMap.value?.[column.path]);
    if (!info || !settings || refused.has(column.path)) return false;
    const target = targetOf(info).value;
    if (target === undefined) {
      // The text of the code is in the row: nothing asks the dictionary before the first press.
      if (column.valueLabel) return true;
      if (!asked.has(info) && typeof window !== "undefined") {
        asked.add(info);
        resolveTarget(info).catch(() => {});
      }
      return false;
    }
    if (typeof target === "string") return target === "unknown";
    const isWorth =
      !!settings.href || !!target.descrField || factPaths(settings, target).length > 0;
    if (DEV && !isWorth) warnEmpty(column, info, settings);
    return isWorth;
  }

  // ── The page of the record ───────────────────────────────

  function targetHref(row: Record<string, unknown>, column: ColumnDef): string | undefined {
    const { href } = settingsOf(column);
    const value = getCellValue(row, column.path);
    const code = codeOf(value);
    if (!href || code === undefined) return undefined;
    if (typeof href === "function") {
      const own = state.askApp(`quickView.${column.path}.href`, () => href(value), undefined);
      return typeof own === "string" && isSafe(own, column) ? own : undefined;
    }
    // A browser takes `/customers/..` for `/`.
    if (code === "." || code === "..") return undefined;
    const filled = fillHref(href, { key: value }, ["key"]);
    return isSafe(filled, column) ? filled : undefined;
  }

  const linkOf: QuickView["linkOf"] = (row, column) => {
    const href = targetHref(row, column);
    if (href === undefined) return undefined;
    const name = inSentence(column.label, texts.locale());
    return {
      href: state.resolveHref(href),
      text: texts.t("UI_TABLE_QUICK_VIEW_OPEN", { record: name }),
    };
  };

  const follow: QuickView["follow"] = (event, row, column) => {
    const at = row && column ? { row, column } : opened.value;
    const href = at && targetHref(at.row, at.column);
    if (!href || event.defaultPrevented || event.button) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    close();
    void followLink(href, {
      // Without a client of its own: the app-wide one knows the way.
      client: client() ?? ({} as ClientLike),
      resolveHref: state.resolveHref,
    }).catch((error: unknown) =>
      console.error("[atscript-ui] The link of the quick view failed:", error),
    );
  };

  // ── Loading ──────────────────────────────────────────────

  let lastId = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let run = 0;

  function stop(): void {
    clearTimeout(timer);
    run++;
  }

  async function load({ value, column }: Opened): Promise<void> {
    stop();
    const mine = run;
    phase.value = "wait";
    record.value = undefined;
    failure.value = undefined;
    let since = 0;
    timer = setTimeout(() => {
      since = Date.now();
      phase.value = "loading";
    }, QUIET_MS);

    let read: Record<string, unknown> | null = null;
    let next: QuickViewContent["phase"];
    let failed: Error | undefined;
    try {
      const info = column.valueHelpInfo!;
      const resolved = await resolveTarget(info);
      // Closed, or on another record, meanwhile: do not even ask.
      if (mine !== run) return;
      const { label, descrField, targetType } = resolved;
      const paths = factPaths(settingsOf(column), resolved);
      const wanted = [label?.field, descrField, ...paths].filter((path) => path !== undefined);
      const source = valueHelpSource(info, sourceOptions);
      read = await learn(source.record(value, factFields(targetType, wanted)), { isOther: true });
      next = read ? "ready" : "none";
    } catch (error) {
      if (mine !== run) return;
      next = isRefusal(error) ? "none" : "failed";
      if (next === "none") refuse(column, error);
      else failed = shownError(toError(error), texts.t);
    }
    if (mine !== run) return;
    clearTimeout(timer);
    const end = () => {
      record.value = read ?? undefined;
      failure.value = failed;
      phase.value = next;
    };
    const rest = since ? LOADING_MS - (Date.now() - since) : 0;
    if (rest > 0) timer = setTimeout(end, rest);
    else end();
  }

  /** The names of the column turn plain with the next rows, not under the hand of the user. */
  function refuse({ path }: ColumnDef, error: unknown): void {
    if (DEV) {
      console.warn(`[atscript-ui] The quick view of "${path}" was refused by the server:`, error);
    }
    const scope = effectScope(true);
    scope.run(() =>
      watch(
        [state.results, state.windowCache],
        () => {
          refused.add(path);
          scope.stop();
        },
        { flush: "sync" },
      ),
    );
  }

  // ── What it shows ────────────────────────────────────────

  const content = computed<QuickViewContent | null>(() => {
    const at = opened.value;
    if (!at) return null;
    const { id, row, column, value, anchor } = at;
    const base = {
      id,
      row,
      column,
      anchor,
      byHover: byHover.value,
      phase: phase.value,
      error: failure.value,
    };
    const target = targetOf(column.valueHelpInfo!).value;
    const resolved = typeof target === "object" ? target : undefined;
    const read = record.value;
    const options = state.textOptions.value;
    const isGone = base.phase === "none" || base.phase === "failed";
    const named = resolved?.label && read;
    const title =
      (named && valueHelpRowText({ labelField: resolved.label!.field }, read).label) ??
      (column.valueLabel && codeOf(getCellValue(row, column.valueLabel.path))) ??
      state.valueText(column, value)?.text ??
      state.cellText(row, column);
    if (isGone) {
      return {
        ...base,
        title,
        description: undefined,
        facts: [],
        record: undefined,
        link: undefined,
      };
    }
    const textOf = (paths: readonly string[]) =>
      resolved ? recordFacts(resolved.targetType, paths, read, options) : [];
    const descr = resolved?.descrField;
    return {
      ...base,
      title,
      description: descr ? (read ? textOf([descr])[0]?.text || undefined : null) : undefined,
      facts: resolved ? textOf(factPaths(settingsOf(column), resolved)) : [],
      record: read,
      link: linkOf(row, column),
    };
  });

  function open(
    row: Record<string, unknown>,
    column: ColumnDef,
    { anchor, byHover: hovered = false }: OpenQuickViewOptions = {},
  ): void {
    const value = getCellValue(row, column.path);
    if (!column.valueHelpInfo || codeOf(value) === undefined) return;
    const now = opened.value;
    if (now && now.column.path === column.path && now.value === value && now.anchor === anchor) {
      // The mouse alone never takes a pinned one back.
      if (!hovered) byHover.value = false;
      return;
    }
    byHover.value = hovered;
    opened.value = { id: ++lastId, row, column, value, anchor };
    void load(opened.value);
  }

  /** The loaded row behind `row`, which may be an older version of it. */
  function loaded(row: Record<string, unknown>): unknown {
    const value = state.rowValueFn(row);
    return state.rowOf(value) ?? value;
  }

  function isOpenAt(row: Record<string, unknown>, { path }: Pick<ColumnDef, "path">): boolean {
    const now = opened.value;
    return now?.column.path === path && (now.row === row || loaded(now.row) === loaded(row));
  }

  function close(): void {
    if (!opened.value) return;
    stop();
    opened.value = null;
  }

  return {
    content,
    open,
    close,
    retry: () => {
      if (opened.value) void load(opened.value);
    },
    follow,
    offers,
    isOpenAt,
    linkOf,
    settingsOf,
  };
}

const views = new WeakMap<ReactiveTableState, QuickView>();

/** The one quick view of the table of `state`. */
export function quickViewOf(
  state: ReactiveTableState,
  env: { texts: UiTexts; client: () => ClientLike | undefined },
): QuickView {
  let view = views.get(state);
  if (!view) views.set(state, (view = createQuickView(state, env.texts, env.client)));
  return view;
}

/** Whether the server said no, and would again; not "wait a moment" (408, 429). */
function isRefusal(error: unknown): boolean {
  const { status } = (error ?? {}) as { status?: unknown };
  return isPickerDeclined(error) && status !== 408 && status !== 429;
}

/** The facts of a column that the user may read. */
function factPaths(settings: QuickViewSettings, resolved: ResolvedValueHelp): readonly string[] {
  return settings.fields?.filter((path) => readsField(resolved, path)) ?? resolved.attrFields;
}

/** A label within a sentence: `Customer` → `customer` in English, `SKU` as it is. */
function inSentence(label: string, locale: string | undefined): string {
  return /^en\b/i.test(locale ?? "en") && /^\p{Lu}(\p{Ll}|\s)/u.test(label)
    ? label[0]!.toLowerCase() + label.slice(1)
    : label;
}

const warned = new Set<string>();
function warnOnce(key: string, message: string): void {
  if (warned.has(key)) return;
  warned.add(key);
  console.warn(`[atscript-ui] ${message}`);
}

function isSafe(href: string, { path }: ColumnDef): boolean {
  if (isSafeLink(href)) return true;
  if (DEV) warnOnce(`href ${path}`, `The \`href\` of the quick view of "${path}" is no address.`);
  return false;
}

function warnEmpty({ path }: ColumnDef, { url }: ValueHelpInfo, { fields }: QuickViewSettings) {
  const why = fields
    ? `the model at ${url} has none of its \`fields\`, or the user may not read them`
    : `the model at ${url} marks no field with @ui.dict.descr or @ui.dict.attr that the user may read`;
  warnOnce(`empty ${path} ${url}`, `The quick view of "${path}" has nothing to show: ${why}.`);
}
