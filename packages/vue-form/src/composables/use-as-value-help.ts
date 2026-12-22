import {
  retainMetaEntry,
  valueHelpFills,
  valueHelpScope,
  valueHelpSource,
  type ClientFactory,
  type ResolvedValueHelp,
  type ValueHelpInfo,
  type ValueHelpScope,
  type ValueHelpSource,
} from "@atscript/ui";
import {
  type ComputedRef,
  type InjectionKey,
  type Ref,
  type ShallowRef,
  computed,
  getCurrentScope,
  inject,
  onScopeDispose,
  onMounted,
  onUnmounted,
  ref,
  shallowRef,
  unref,
  watch,
} from "vue";
import { HIDDEN_KEY } from "./internal-keys";
import { useAsData } from "./use-as-data";
import { useAsTexts, useUiLocaleKey } from "./use-as-locale";

/** Vue inject key used by `AsForm` to publish a per-form `ClientFactory` override. */
export const CLIENT_FACTORY_KEY: InjectionKey<ClientFactory> = Symbol("as-client-factory");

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

const DEBOUNCE_MS = 300;

export function useAsValueHelp(options: UseAsValueHelpOptions): UseAsValueHelpReturn {
  const { info, model, onBlur, open, readonly } = options;
  const limit = options.limit ?? 20;

  // The form around the field: host values are read from it, fills written into it.
  const data = useAsData();
  const siblings = new Map<string, ComputedRef<unknown>>();
  const readSibling = (local: string): unknown => {
    let value = siblings.get(local);
    if (!value) siblings.set(local, (value = data.siblingValue(local)));
    return value.value;
  };
  const scope = computed(() => valueHelpScope(info, readSibling));
  /** Siblings the binding reads as host values: a clear never empties them. */
  const hostLocals = new Set(info.hostFilter?.map((h) => h.local));
  /** What this field's last pick wrote into each fill target. */
  const written = new Map<string, unknown>();

  // Resolution order: nearest-ancestor prop override → app-wide default → built-in `new Client(url)`.
  // Only applied when this is the first consumer for `info.url` — the shared
  // meta cache reuses an existing Client if one was already created.
  const injectedFactory = inject(CLIENT_FACTORY_KEY, null) ?? undefined;
  // The app's texts pick the locale's entry and receive the texts `/meta` serves.
  const texts = useAsTexts();
  const scoped = !!getCurrentScope();
  // The picker works in the browser only (`kickoff` runs on mount): a server
  // render asks nothing — a `/meta` answered after the HTML was written would
  // only merge texts the page never showed.
  const browser = typeof window !== "undefined";
  let release: (() => void) | undefined;
  let source: ValueHelpSource | undefined;
  /** Binds the dictionary in the app's current locale — its entry held while mounted. */
  function bindEntry(): void {
    const next = valueHelpSource(info, { texts, clientFactory: injectedFactory });
    const previous = release;
    release = scoped ? retainMetaEntry(next.entry) : undefined;
    previous?.();
    source = next;
  }
  const fieldHidden = inject(HIDDEN_KEY, undefined);
  const hidden = options.hidden ?? (() => !!unref(fieldHidden));
  if (browser && !hidden()) bindEntry();
  if (scoped) onScopeDispose(() => release?.());

  const resolved = shallowRef<ResolvedValueHelp | null>(null);
  const status = ref<UseAsValueHelpStatus>("loading");
  const searchText = ref("");
  const results: ShallowRef<Record<string, unknown>[]> = shallowRef([]);
  const searching = ref(false);

  let debounceTimer: ReturnType<typeof setTimeout> | undefined;
  let kickoffPromise: Promise<void> | undefined;
  /** Bumped per kickoff: a superseded one (a previous locale's) never lands. */
  let kickoffSeq = 0;
  let lastSearchedText: string | undefined;
  /** Bumped per search: a superseded one (an older text or locale) never lands. */
  let searchSeq = 0;

  onUnmounted(() => {
    if (debounceTimer !== undefined) clearTimeout(debounceTimer);
  });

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

  // A locale switch without a remount — of the app's `provideAsLocale` getter
  // or of `setUiLocale`: from now on the picker asks in the new locale, through
  // the same factory; a started resolve restarts in it, and its arrival re-runs
  // the current search.
  function followLocale(): void {
    if (!browser || !source) return;
    bindEntry();
    lastSearchedText = undefined;
    searchSeq++;
    if (!kickoffPromise) return;
    kickoffPromise = undefined;
    void kickoff();
  }
  // `sync`: a `setUiLocale` re-binds before its caller goes on.
  watch(useUiLocaleKey(texts), followLocale, { flush: "sync" });

  function scheduleSearch(text: string) {
    if (debounceTimer !== undefined) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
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
        filter: scope.value.filter,
      });
      if (mine === searchSeq) results.value = result.items;
    } catch {
      if (mine !== searchSeq) return;
      results.value = [];
      // Not an answer: the next open or search asks again.
      lastSearchedText = undefined;
    } finally {
      if (mine === searchSeq) searching.value = false;
    }
  }

  watch(searchText, (text) => {
    if (resolved.value) scheduleSearch(text);
  });

  watch(resolved, (r) => {
    if (r && !readonly?.()) void doSearch(searchText.value);
  });

  // A changed host value re-scopes the picker: an open one searches again (also for an
  // unchanged text), a closed one on its next open.
  if (info.hostFilter?.length) {
    watch(scope, () => {
      lastSearchedText = undefined;
      if (resolved.value && (!open || open.value)) void doSearch(searchText.value);
    });
  }
  // An open that finds no search yet (re-scoped, or never asked while read-only) searches.
  if (open) {
    watch(open, (isOpen) => {
      if (isOpen && resolved.value && lastSearchedText === undefined) {
        void doSearch(searchText.value);
      }
    });
  }

  onMounted(() => {
    if (!hidden()) void kickoff();
  });
  watch(hidden, (isHidden) => {
    if (!isHidden) void kickoff();
  });

  function selectItem(item: Record<string, unknown>) {
    const val = item[info.targetField];
    model.value = val;
    written.clear();
    for (const fill of valueHelpFills(info, item)) {
      written.set(fill.local, fill.value);
      // committed like an edit (tracked, re-validated); an unchanged value is not rewritten
      if (!Object.is(readSibling(fill.local), fill.value)) data.setSibling(fill.local, fill.value);
    }
    onBlur();
  }

  function commitValue(value: unknown) {
    model.value = value;
    // Only what this field's last pick wrote, while the target still holds it — never a
    // field the binding reads as a host value (it scopes the picker, the user set it).
    for (const [local, wrote] of written) {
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
    kickoff,
    selectItem,
    clear,
    commitValue,
    scope,
  };
}
