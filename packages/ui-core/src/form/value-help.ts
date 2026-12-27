import {
  retainMetaEntry,
  valueHelpFills,
  valueHelpScope,
  valueHelpSource,
  type ClientFactory,
  type ResolvedValueHelp,
  type UiTexts,
  type ValueHelpInfo,
  type ValueHelpScope,
  type ValueHelpSource,
} from "@atscript/ui";
import {
  computed,
  ref,
  shallowRef,
  unref,
  watch,
  type ComputedRef,
  type Ref,
  type ShallowRef,
  type Unit,
} from "../reactivity";
import { createUiLocaleKey } from "../locale/ui-locale-key";
import { isWithoutAnswer } from "../network";
import { createWatcher, startUnits } from "../units";
import type { FieldScope, MaybeFormHandle } from "./context";
import { createFieldData } from "./field-data";

export interface UseAsValueHelpOptions {
  info: ValueHelpInfo;
  model: { value: unknown };
  onBlur: () => void;
  /**
   * Whether the picker's list is open. A changed host value
   * (`ValueHelpInfo.hostFilter`) searches again at once while it is, else on
   * the next open. Left out: at once.
   */
  open?: Ref<boolean>;
  /** Rows per search. Default 20. */
  limit?: number;
  /**
   * While it returns `true` (a read-only field, which opens no list) the
   * picker asks no rows; with `open`, the first open searches.
   */
  readonly?: () => boolean;
  /**
   * While it returns `true` the picker asks nothing, `/meta` included; shown, it starts.
   * Default: whether the field around it is hidden — its own flag or an enclosing field's.
   */
  hidden?: () => boolean;
}

export type UseAsValueHelpStatus = "loading" | "ready" | "error";

export interface UseAsValueHelpReturn {
  resolved: ShallowRef<ResolvedValueHelp | null>;
  status: Ref<UseAsValueHelpStatus>;
  searchText: Ref<string>;
  results: ShallowRef<Record<string, unknown>[]>;
  searching: Ref<boolean>;
  /** Whether `results` are not those of `searchText` yet: a search is due or runs. */
  pending: ComputedRef<boolean>;
  /** The last search was not answered, so `results` are empty; `true` until one is. */
  failed: Ref<boolean>;
  /** It has `failed` because nothing has answered: there is no connection. */
  isOffline: Ref<boolean>;
  /** Searches for `searchText` at once, when `pending` and no search runs, or when it `failed`. */
  searchNow: () => void;
  kickoff: () => Promise<void>;
  /**
   * The one pick path: commits `item[info.targetField]`, writes the binding's
   * fills (`ValueHelpInfo.fill`) into their sibling fields as edits, and
   * validates the field (`onBlur`).
   */
  selectItem: (item: Record<string, unknown>) => void;
  /**
   * Clear the picker: set the model to `value` (`undefined` — unset — when
   * omitted) and empty the search text. A field this field's last pick filled
   * is cleared too while it still holds what the pick wrote — unless the
   * binding also reads it as a host value: to `null` on an
   * edit form (`FormDef.edit`; a whole-record update clears it too), else
   * `undefined`.
   */
  clear: (value?: unknown) => void;
  /**
   * Commit `value` without a row (a dropdown value several rows hold): no
   * fills, and what this field's last pick filled is cleared by the rule of
   * {@link clear}, so no stale fill stays next to the new value.
   */
  commitValue: (value: unknown) => void;
  /**
   * The scope the picker searches with: the binding's filter with the form's
   * host values, and the fields they pin (`valueHelpScope`).
   */
  scope: ComputedRef<ValueHelpScope>;
}

/** What a value help takes from around its form. */
export interface ValueHelpEnvironment {
  /** The app's UI texts: their locale picks the dictionary's, which adds the texts it serves. */
  texts: UiTexts;
  /** The form's client factory. Default: the app-wide one. */
  clientFactory?: ClientFactory;
}

/**
 * A field's value help. Started, it reads the dictionary — in the browser, and not while hidden —
 * searches it as the text and the scope change, and follows the locale.
 */
export interface ValueHelp extends UseAsValueHelpReturn, Unit {
  start: (options?: ValueHelpStart) => () => void;
}

export interface ValueHelpStart {
  /** `false`: no rows are asked before `kickoff()`, or before a hidden field shows. */
  ask?: boolean;
  /** `false`: the dictionary may leave the cache meanwhile — for a start nobody stops. */
  hold?: boolean;
}

const DEBOUNCE_MS = 300;

/** The value help of the field at `scope`: host values are read next to it, fills written there. */
export function createValueHelp(
  form: MaybeFormHandle,
  scope: FieldScope,
  options: UseAsValueHelpOptions,
  env: ValueHelpEnvironment,
): ValueHelp {
  const { info, model, onBlur, open, readonly } = options;
  const limit = options.limit ?? 20;
  const hidden = options.hidden ?? (() => !!unref(scope.hidden));

  const data = createFieldData(form, scope);
  const siblings = new Map<string, ComputedRef<unknown>>();
  const readSibling = (local: string): unknown => {
    let value = siblings.get(local);
    if (!value) siblings.set(local, (value = data.siblingValue(local)));
    return value.value;
  };
  const searchScope = computed(() => valueHelpScope(info, readSibling));
  /** Siblings the binding reads as host values: a clear never empties them. */
  const hostLocals = new Set(info.hostFilter?.map((h) => h.local));
  /** What this field's last pick wrote into each fill target. */
  const written = new Map<string, unknown>();

  let source: ValueHelpSource | undefined;
  let release: (() => void) | undefined;
  let holding = false;
  /** Binds the dictionary in the app's current locale — its entry held while started (`hold`). */
  function bindEntry(): void {
    // The client factory counts for the first reader of `info.url`: the meta cache shares its client.
    source = valueHelpSource(info, env);
    const previous = release;
    release = holding ? retainMetaEntry(source.entry) : undefined;
    previous?.();
  }

  const resolved = shallowRef<ResolvedValueHelp | null>(null);
  const status = ref<UseAsValueHelpStatus>("loading");
  const searchText = ref("");
  const results: ShallowRef<Record<string, unknown>[]> = shallowRef([]);
  const searching = ref(false);
  const failed = ref(false);
  const isOffline = ref(false);
  /** The text `results` are for; `undefined` before the first ones. */
  const searchedText = ref<string>();
  const pending = computed(() => searching.value || searchText.value !== searchedText.value);

  /** The text whose search waits for the typing to end. */
  let waiting: string | undefined;
  let debounceTimer: ReturnType<typeof setTimeout> | undefined;
  let kickoffPromise: Promise<void> | undefined;
  /** Bumped per kickoff: a superseded one (a previous locale's) never lands. */
  let kickoffSeq = 0;
  let lastSearchedText: string | undefined;
  /** Bumped per search: a superseded one (an older text or locale) never lands. */
  let searchSeq = 0;

  async function kickoff(): Promise<void> {
    if (kickoffPromise) return kickoffPromise;
    const mine = ++kickoffSeq;
    if (!source) bindEntry();
    kickoffPromise = source!
      .resolve()
      .then((r) => {
        if (mine !== kickoffSeq) return;
        resolved.value = r;
        status.value = "ready";
      })
      .catch(() => {
        if (mine === kickoffSeq) status.value = "error";
      });
    return kickoffPromise;
  }

  // A locale switch without a remount — of the app's getter or of `setUiLocale`: from now on
  // the picker asks in the new locale, through the same factory; a started resolve restarts in
  // it, and its arrival re-runs the current search.
  function followLocale(): void {
    if (!source) return;
    bindEntry();
    lastSearchedText = undefined;
    searchSeq++;
    if (!kickoffPromise) return;
    kickoffPromise = undefined;
    void kickoff();
  }

  function scheduleSearch(text: string) {
    clearTimeout(debounceTimer);
    waiting = text;
    debounceTimer = setTimeout(() => {
      waiting = undefined;
      void doSearch(text);
    }, DEBOUNCE_MS);
  }

  async function doSearch(text: string) {
    const s = source;
    if (!resolved.value || !s) return;
    if (text === lastSearchedText) return;
    lastSearchedText = text;
    const mine = ++searchSeq;
    searching.value = true;
    try {
      const result = await s.search({
        text: text || undefined,
        mode: "form",
        limit,
        // `@ui.valueHelp` scope with the form's host values; the source
        // selects what the binding needs (the committed field, its columns and fill targets)
        filter: searchScope.value.filter,
      });
      if (mine !== searchSeq) return;
      results.value = result.items;
      searchedText.value = text;
      failed.value = false;
      isOffline.value = false;
    } catch (error) {
      if (mine !== searchSeq) return;
      isOffline.value = isWithoutAnswer(error);
      results.value = [];
      searchedText.value = text;
      failed.value = true;
      // Not an answer: the next open or search asks again.
      lastSearchedText = undefined;
    } finally {
      if (mine === searchSeq) searching.value = false;
    }
  }

  function searchNow() {
    clearTimeout(debounceTimer);
    waiting = undefined;
    void doSearch(searchText.value);
  }

  const localeKey = createUiLocaleKey(env.texts);
  const units: Unit[] = [
    localeKey,
    // `sync`: a `setUiLocale` re-binds before its caller goes on.
    createWatcher(localeKey.key, followLocale, { flush: "sync" }),
    createWatcher(searchText, (text) => {
      if (resolved.value) scheduleSearch(text);
    }),
    createWatcher(resolved, (r) => {
      if (r && !readonly?.()) void doSearch(searchText.value);
    }),
  ];
  // A changed host value re-scopes the picker: an open one searches again (also for an
  // unchanged text), a closed one on its next open.
  if (info.hostFilter?.length) {
    units.push(
      createWatcher(searchScope, () => {
        lastSearchedText = undefined;
        if (resolved.value && (!open || open.value)) void doSearch(searchText.value);
      }),
    );
  }
  // An open that finds no search yet (re-scoped, or never asked while read-only) searches.
  if (open) {
    units.push(
      createWatcher(open, (isOpen) => {
        if (isOpen && resolved.value && lastSearchedText === undefined) {
          void doSearch(searchText.value);
        }
      }),
    );
  }

  function start({ ask = true, hold = true }: ValueHelpStart = {}): () => void {
    // A server render asks nothing: a `/meta` answered after the HTML was written would only
    // merge texts the page never showed.
    if (typeof window === "undefined") return () => {};
    holding = hold;
    const show = (kick: boolean) => {
      if (hidden()) return;
      if (hold ? !release : !source) bindEntry();
      if (kick) void kickoff();
    };
    show(ask);
    const stop = startUnits(units);
    const unwatch = watch(hidden, () => show(true));
    if (waiting !== undefined) scheduleSearch(waiting);
    return () => {
      holding = false;
      clearTimeout(debounceTimer);
      stop();
      unwatch();
      release?.();
      release = undefined;
    };
  }

  function selectItem(item: Record<string, unknown>) {
    const fills = valueHelpFills(info, item, resolved.value);
    // A field that this row does not fill loses what the pick before wrote into it.
    commit(item[info.targetField], new Set(fills.map(({ local }) => local)));
    for (const fill of fills) {
      written.set(fill.local, fill.value);
      // committed like an edit (tracked, re-validated); an unchanged value is not rewritten
      if (!Object.is(readSibling(fill.local), fill.value)) data.setSibling(fill.local, fill.value);
    }
    onBlur();
  }

  const commitValue = (value: unknown) => commit(value);

  /** The last pick's fills are cleared, but for `refilled`. */
  function commit(value: unknown, refilled?: ReadonlySet<string>) {
    model.value = value;
    // Only what this field's last pick wrote, while the target still holds it — never a
    // field the binding reads as a host value (it scopes the picker, the user set it).
    for (const [local, wrote] of written) {
      if (refilled?.has(local)) continue;
      if (wrote !== undefined && !hostLocals.has(local) && Object.is(readSibling(local), wrote)) {
        // A cleared fill on an edit form holds `null`, so a whole-record update clears it too.
        data.setSibling(local, data.edit.value ? null : undefined);
      }
    }
    written.clear();
  }

  function clear(value?: unknown) {
    commitValue(value);
    searchText.value = "";
    // Lists every match again (a search still running for the old text is
    // superseded), so the reopened list is not stuck on the old results.
    void doSearch("");
  }

  return {
    resolved,
    status,
    searchText,
    results,
    searching,
    failed,
    isOffline,
    pending,
    searchNow,
    kickoff,
    selectItem,
    clear,
    commitValue,
    scope: searchScope,
    start,
  };
}
