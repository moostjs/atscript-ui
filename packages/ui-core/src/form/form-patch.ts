import {
  buildFormDiff,
  buildFormRebase,
  collectDirtyPaths,
  deepClone,
  DEV,
  getByPath,
  setByPath,
  unionVariantChanged,
  type FormDef,
  type FormDiffOptions,
  type FormFieldChange,
  type FormRebaseOptions,
} from "@atscript/ui";
import {
  computed,
  isProxy,
  isRef,
  ref,
  toRaw,
  watch,
  type ComputedRef,
  type Unit,
} from "../reactivity";

/**
 * What {@link AsFormPatchHandle.rebaseOnto} did: the user's edits that are left on top of the new
 * baseline, and the fields in conflict.
 */
export interface RebaseOntoResult {
  /**
   * The paths changed on both sides to different values, and those of an object that one side has
   * unset while the other changed a field inside it.
   */
  conflicts: string[];
  /** The user's edits on top of the new baseline. */
  reapplied: FormFieldChange[];
}

/**
 * What a form with `trackChanges` has changed. The current data is compared with
 * a baseline: the data as it was loaded, or at the last `rebase` / `rebaseOnto`.
 * A value set back to its baseline is no change. The outcome is a list of
 * changes by field, and a patch of the record for `@atscript/db` (arrays with a
 * key as `$update` / `$insert` / `$remove`, `$cas` for a versioned record).
 */
export interface AsFormPatchHandle {
  /**
   * Whether the current data differs from the baseline: `false` again once
   * every value is set back.
   */
  isDirty: ComputedRef<boolean>;
  /**
   * What differs, field by field; a field set back to its baseline drops out.
   * `before` / `after` are the values of the baseline and the current data
   * themselves, not copies.
   */
  changes: ComputedRef<FormFieldChange[]>;
  /**
   * The changes as a patch of the record, for an update through
   * `@atscript/db`: made anew at each call, `{}` when nothing changed. With a
   * `@db.column.version` column it carries `$cas`, so that the server refuses it
   * when the record has changed since; `opts.cas: false` leaves that out.
   *
   * `TPatch` is the type of the patch: `getPatch<PatchOf<typeof Ticket>>()`, with the `PatchOf` of
   * `@atscript/db-client`. It is taken as it is said.
   */
  getPatch: <TPatch extends Record<string, any> = Record<string, unknown>>(
    opts?: FormDiffOptions,
  ) => TPatch;
  /** What differs, field by field, as it is at the call. */
  getChanges: () => FormFieldChange[];
  /**
   * Whether the field at the dotted `path` differs from the baseline. An object
   * does when a field inside it does, and `""`, the form itself, when any field
   * does. An array counts as a whole: `items` differs, never `items.0.qty`.
   */
  isDirtyPath: (path: string) => boolean;
  /**
   * Starts to track from new data after a save, so that the form counts as unchanged. The fields
   * keep their state. Does nothing without `trackChanges`.
   */
  rebase: {
    /**
     * Makes the current data the baseline, so the form is clean again: for a save during which
     * nothing could be typed, as anything typed meanwhile would count as saved. It can be an
     * event handler as it is; the event is ignored.
     */
    (): void;
    /**
     * Makes `snapshot` the baseline: a copy of the form's data container `{ value }`, made when
     * the save began (`deepClone(formData)`). The form's data stays as it is, and what the user
     * changed since is an edit, also one back to the value before the save. When the server has
     * more to tell (a new version, fields of its own), {@link rebaseOnto} the row read after the
     * save next.
     *
     * A copy of the form's own data, not what the submit hands over: that is normalized and lacks
     * the fields the server owns. With anything but such a container the current data becomes the
     * baseline, as without an argument, and development reports it.
     */
    (snapshot: { value?: unknown }): void;
  };
  /**
   * Takes over a newer version of the record, with the user's edits on top:
   * `upstream` becomes the baseline, and the form's data becomes `upstream` plus
   * what was changed against the old baseline.
   *
   * - fields the user has not changed take the value of `upstream`,
   * - the user's edits stay,
   * - a field changed on both sides, to different values, is a conflict:
   *   `opts.conflict` `'ours'` (default) keeps the user's value, `'theirs'`
   *   takes the one of `upstream`,
   * - the rows of a related table (`@db.rel.from`, `.via`) are merged one by one: those that
   *   others have added stay.
   *
   * `upstream` is a container `{ value }` as the form's data is; a bare row, or
   * `{ value }` without a row, changes nothing and is reported in development.
   * The form's container stays the same object, only its `value` is written. The
   * next `getPatch()` has the edits that were kept (`reapplied`), and nothing else.
   *
   * Returns the paths in conflict and the edits that were kept: none without
   * `trackChanges`.
   */
  rebaseOnto: (upstream: Record<string, unknown>, opts?: FormRebaseOptions) => RebaseOntoResult;
}

/** The change tracker of one form: its public `handle`, and the baseline for a revert. */
export interface AsFormPatch extends Unit {
  handle: AsFormPatchHandle;
  cloneBaseline: () => Record<string, unknown> | undefined;
}

/**
 * Internal factory invoked by the form when `trackChanges` is enabled. Owns
 * the deep-clone baseline lifecycle:
 *
 * - captures a DEEP CLONE of the wrapped form-data the moment tracking becomes
 *   active (and, if data is not yet available, when it first arrives),
 * - re-captures automatically when the container's `value` is replaced by
 *   identity while the form is still CLEAN — the fetch-then-fill
 *   `formData.value = row` on a form seeded with `createAsFormDef` defaults; a
 *   DIRTY swap keeps the old baseline and still needs an explicit rebase,
 * - re-baselines on `reset()` (the form's own reset path calls `rebase()`),
 * - exposes `rebase(snapshot?)` so a consumer can re-baseline after a successful save,
 * - hands `useAsForm` a clone of the baseline for `revert()` (`cloneBaseline`,
 *   `undefined` before real data has arrived) next to the public `handle`.
 *
 * The clone is mandatory: `buildFormDiff` keeps LIVE references into the
 * supplied baseline, so a shared reference would be mutated by subsequent
 * edits and the diff would always come back empty.
 *
 * Reactivity: a single revert-aware `diff` computed drives `isDirty` /
 * `changes`. It subscribes to EVERY leaf of the live data (one tracking walk,
 * like a deep watch, but synchronous and only when read) — so any leaf
 * mutation re-evaluates it, including the leaves of a freshly-inserted keyed
 * row that `buildFormDiff` pushes by reference without reading — and then
 * diffs the RAW data, so the diff walk itself pays no proxy overhead. The
 * change list still carries the live reactive `after` references. OFF stays
 * zero-cost: `createAsFormPatch` is never called when tracking is disabled.
 * It recomputes only when the live data or the baseline (`baselineRev`)
 * changes, and Vue caches the result between reads. The dirty-path closure
 * keeps its identity while its membership is unchanged, so per-field
 * `isDirty` computeds re-run only when a field actually flips.
 *
 * @param def       getter for the form's `FormDef`
 * @param getData   getter for the WRAPPED form-data container `{ value }`. Before
 *                  real domain data arrives `useAsForm` yields the empty internal
 *                  fallback `{}` (no `value` key); the tracker treats that as
 *                  "no data yet" and defers the baseline until a `{ value: … }`
 *                  container appears (the fetch-then-fill flow). The SAME
 *                  container reference is also the write target for
 *                  `rebaseOnto` — mutating its `.value` preserves the bound
 *                  `:form-data` identity so the deep watch fires once.
 * @param onRebased optional callback fired when `rebaseOnto` lands a different union
 *                  variant, so that the host can start its fields over (bump a key): one of
 *                  the app's own may have picked its variant when it mounted.
 * @param prepare   what the form does to loaded data when it starts: done to the first
 *                  baseline's copy too, so that is no edit.
 * @param compute   writes into a copy of a container what the form's computed fields write into
 *                  `source`, the container copied: another change, and still no edit of the user's.
 */
export function createAsFormPatch(
  def: () => FormDef,
  getData: () => Record<string, unknown>,
  onRebased?: () => void,
  prepare?: (value: unknown) => void,
  compute?: (copy: Record<string, unknown>, source: Record<string, unknown>) => void,
): AsFormPatch {
  // Deep-clone baseline snapshot. `undefined` until real (wrapped) data first
  // becomes available (async form data). A revision counter bumps the dependent
  // computeds whenever the baseline is (re)captured.
  let baseline: Record<string, unknown> | undefined;
  const baselineRev = ref(0);

  /**
   * Deep-clones the current wrapped container, or returns `undefined` when no
   * real domain data exists yet. "No data yet" = the container has no `value`
   * key or its `value` is `undefined` (the `{}` internal fallback, or a
   * `:form-data` ref that has not resolved). Capturing the empty fallback as the
   * baseline would make every field read as dirty once real data replaces it,
   * so we wait for a genuine `{ value: … }` container.
   */
  function snapshot(): Record<string, unknown> | undefined {
    const cur = getData();
    if (cur.value === undefined) return undefined;
    return deepClone(cur, toRaw) as Record<string, unknown>;
  }

  function capture(): void {
    baseline = snapshot();
    baselineRev.value++;
  }

  // Capture immediately if real data is already present; otherwise wait for the
  // first `{ value: … }` container (fetch-then-fill `:form-data`). Watch the
  // wrapped `value` so we react when an external ref resolves from
  // `undefined`/`{}` to a real container.
  //
  // The same watcher also re-captures when the container's
  // `value` is REPLACED BY IDENTITY while the form is still CLEAN — the
  // `formData.value = row` that follows a fetch on a form seeded by
  // `createAsFormDef` (whose defaults object is a perfectly real `{ value: … }`
  // container, so the deferred branch above never applies). A clean swap is
  // unambiguously a new baseline: there is nothing the user typed that adopting
  // it could lose, and keeping the defaults baseline would mark every field
  // dirty and turn the first `getPatch()` into a whole-row write. A DIRTY swap
  // stays ambiguous (local edits must be preserved or dropped deliberately) and
  // still requires an explicit `rebase()` / `rebaseOnto()`.
  //
  // Dirtiness is measured against the PREVIOUS container contents, not the live
  // ones: by the time the callback runs the new value is already in place, and
  // diffing that against the old baseline would report "dirty" for exactly the
  // swap we are trying to absorb. `flush: 'sync'` keeps the new baseline
  // observable to a `getPatch()` issued in the same tick as the assignment.
  capture();
  if (baseline) prepare?.((baseline as Record<string, unknown>).value);
  let seen = getData().value;
  function follow(next: unknown): void {
    const prev = seen;
    if (next === prev) return;
    seen = next;
    if (baseline === undefined) {
      capture();
      return;
    }
    // Clean swap → adopt. Dirty swap → keep the baseline (and the edits).
    if (prev !== undefined && isEdited(baseline, { value: prev })) return;
    capture();
  }
  /** Whether the user changed `current`: a record may come without the values of computed fields. */
  function isEdited(loaded: Record<string, unknown>, current: Record<string, unknown>): boolean {
    if (!buildFormDiff(def(), loaded, current).isDirty) return false;
    if (!compute) return true;
    const [before, after] = [loaded, current].map((source) => {
      const copy = deepClone(source, toRaw);
      compute(copy, source);
      return copy;
    });
    return buildFormDiff(def(), before!, after!).isDirty;
  }
  function start(): () => void {
    // A value replaced since the creation or the last stop is adopted now, by the same rule —
    // with the edits made in it until now, which nothing can tell from what was loaded.
    follow(getData().value);
    return watch(() => getData().value, follow, { flush: "sync" });
  }

  // Revert-aware reactive diff. It depends on every leaf of the live data
  // (`trackDeep` — the same walk a deep watch does, but synchronous, so a read
  // right after a mutation is never stale), on `baselineRev` (so a `rebase()`
  // re-evaluates) and on `def()`. The diff itself runs on the RAW data: the
  // subscription is already complete, so walking proxies again would only add
  // overhead.
  const diff = computed(() => {
    void baselineRev.value; // re-run after a (re)capture
    // `baseline === undefined` is the single "no real data yet" sentinel — set
    // by `snapshot()` when the wrapped container has no `value`.
    if (baseline === undefined) {
      return { isDirty: false, changes: [] as FormFieldChange[] };
    }
    const data = getData();
    trackDeep(data);
    const result = buildFormDiff(def(), baseline, rawContainer(data));
    // `after` is a live reference into the current data — hand out the
    // reactive one, exactly as a diff over the live proxies would.
    const changes =
      result.changes.length === 0
        ? result.changes
        : result.changes.map((change) => ({ ...change, after: getByPath(data, change.path) }));
    return { isDirty: result.isDirty, changes };
  });

  const isDirty = computed(() => diff.value.isDirty);
  const changes = computed(() => diff.value.changes);

  // Precomputed prefix-closure of the change list (paths + ancestors + root).
  // Backs `isDirtyPath` with an O(1) `Set.has` instead of a per-call linear
  // prefix scan, so a form rendering one field per leaf no longer pays
  // O(fields × changes) per keystroke. Internal to the composable; not exposed
  // on the public handle. Memoised by Vue — rebuilt only when the change list
  // invalidates (`collectDirtyPaths` returns the same membership as
  // `isPathDirty`, locked by an `@atscript/ui` invariant test).
  //
  // Kept by identity while the membership is unchanged (the common keystroke
  // in an already-dirty field), so per-field `isDirty` computeds built on
  // `isDirtyPath` re-run only when some path actually flips.
  const dirtyPaths = computed<Set<string>>((prev) => {
    const next = collectDirtyPaths(changes.value);
    return prev !== undefined && sameMembers(prev, next) ? prev : next;
  });

  // On-demand builders — diff against a frozen RAW clone of the current data so
  // the returned patch/changes are de-aliased and proxy-free. `buildFormDiff`
  // returns LIVE references into its `current` argument ($insert items, $replace
  // arrays, whole-object SET sub-objects); building from the live reactive
  // container would let later edits mutate an already-returned patch and would
  // carry Vue reactive proxies onto the wire. Cloning `current` (the baseline is
  // already a clone) isolates the after-side. Safe to call at submit time. Empty
  // results when tracking has no baseline yet.
  function getPatch<TPatch extends Record<string, any>>(opts?: FormDiffOptions): TPatch {
    if (baseline === undefined) return {} as TPatch;
    const frozen = deepClone(getData(), toRaw);
    return buildFormDiff(def(), baseline, frozen, opts).patch as TPatch;
  }

  function getChanges(): FormFieldChange[] {
    if (baseline === undefined) return [];
    const frozen = deepClone(getData(), toRaw);
    return buildFormDiff(def(), baseline, frozen).changes;
  }

  // O(1) membership against the precomputed dirty-path closure. Reads the
  // REACTIVE `dirtyPaths` computed so a per-field `isDirty` built on this
  // re-evaluates whenever the change list invalidates. The closure is built by
  // `@atscript/ui`'s `collectDirtyPaths` — the prefix logic is never
  // reimplemented here, and `dirtyPaths.has(p) === isPathDirty(changes, p)` for
  // every `p` (locked by an `@atscript/ui` invariant test).
  function isDirtyPath(path: string): boolean {
    return dirtyPaths.value.has(path);
  }

  function rebase(snapshot?: unknown): void {
    const data = getData();
    if (snapshot !== undefined && !isEvent(snapshot) && data.value !== undefined) {
      if (isContainerFor(snapshot, data, def())) {
        baseline = deepClone(snapshot, toRaw);
        baselineRev.value++;
        return;
      }
      if (DEV) {
        console.error(
          "[atscript-ui] rebase() got something that is no copy of the form's data container " +
            "`{ value }`, and took the current data as saved, with anything typed during the save. " +
            "Pass a copy made when the save began, `rebase(deepClone(formData))`, or nothing: " +
            "`.then(() => form.rebase())`, not `.then(form.rebase)`.",
        );
      }
    }
    capture();
  }

  // One reactive write into the form's own container, which stays the bound object.
  const write = (value: unknown) => setByPath(getData(), "", value);

  /**
   * 3-way rebase onto a fresh upstream snapshot (see
   * {@link AsFormPatchHandle.rebaseOnto}). One reactive write, then an explicit
   * re-baseline to the upstream snapshot.
   */
  function rebaseOnto(
    upstream: Record<string, unknown>,
    opts?: FormRebaseOptions,
  ): RebaseOntoResult {
    if (!isContainerFor(upstream, getData(), def())) {
      if (DEV) {
        console.error(
          "[atscript-ui] rebaseOnto() got something that is no container `{ value }` of this " +
            "form's data, and did nothing, as it would have emptied the form. Pass the row in its " +
            "container: `rebaseOnto({ value: row })`.",
        );
      }
      return { conflicts: [], reapplied: getChanges() };
    }
    // De-proxy the upstream container so the merge + baseline are proxy-free.
    const u = deepClone(upstream, toRaw) as Record<string, unknown>;

    // Fetch-then-fill defer: no baseline yet → adopt upstream wholesale and let
    // the deferred-capture watcher (or an explicit capture) baseline it. No
    // local diff exists to reapply, so there are no conflicts and nothing
    // reapplied.
    if (baseline === undefined) {
      const before = deepClone(getData(), toRaw) as Record<string, unknown>;
      write(u.value);
      if (unionVariantChanged(def(), before, u)) onRebased?.();
      // If real data is now present, baseline it immediately (the deferred
      // watcher also covers the async case where `getData()` is still empty).
      capture();
      return { conflicts: [], reapplied: [] };
    }

    // Normal 3-way merge. Diff the LIVE current against the OLD baseline,
    // reapply onto a clone of upstream. Same diffOptions the tracker uses for
    // its own change list (default `buildFormDiff` opts — version-column / $cas
    // exclusion already baked into the engine).
    const current = deepClone(getData(), toRaw) as Record<string, unknown>;
    const rebased = buildFormRebase(def(), baseline, current, u, opts);
    const { next, conflicts, reapplied } = rebased;

    // Did any union path land a different variant? Compare `next` against the
    // live `current` — the picker's setup-time index reflects the last-committed
    // (current) data, so a difference there is exactly when it would show a stale
    // variant after the write. Detect BEFORE the write.
    const variantMoved = unionVariantChanged(def(), current, next);

    // SINGLE reactive write — preserve the bound container identity so the
    // consumer's `:form-data` ref stays the same object and the deep watch fires
    // once. `next.value` is already a fresh, proxy-free deep clone.
    write(next.value);

    // Re-baseline EXPLICITLY to the upstream snapshot (with the related rows it was read
    // without, see `FormRebaseResult.baseline`) — NOT `capture()`, which
    // would snapshot the live container (now holding `next`) and make the
    // reapplied edits read clean. Assigning it directly (no extra clone) is safe:
    // live edits mutate `next.value` — a SEPARATE deep clone — never it; and the
    // only references shared into it are `reapplied[].before`, which alias the
    // baseline exactly like `changes[].before` do (the same read-only contract),
    // so an extra clone buys nothing.
    baseline = rebased.baseline;
    baselineRev.value++;

    // A landed union variant won't re-detect on a data swap — force-remount the
    // field subtree only when one actually moved (avoid disrupting focus/scroll
    // on the common no-variant-change rebase).
    if (variantMoved) onRebased?.();

    return { conflicts, reapplied };
  }

  return {
    handle: { isDirty, changes, getPatch, getChanges, isDirtyPath, rebase, rebaseOnto },
    cloneBaseline: () => (baseline === undefined ? undefined : deepClone(baseline)),
    start,
  };
}

/**
 * Subscribes the running effect to every leaf reachable from `value` — the
 * walk Vue's deep watch performs (refs, arrays, Map/Set, plain objects;
 * `markRaw` values skipped).
 */
function trackDeep(value: unknown, seen: Set<unknown> = new Set()): void {
  if (typeof value !== "object" || value === null || seen.has(value)) return;
  if ((value as Record<string, unknown>).__v_skip) return;
  seen.add(value);
  if (isRef(value)) {
    trackDeep(value.value, seen);
  } else if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) trackDeep(value[i], seen);
  } else if (value instanceof Set || value instanceof Map) {
    value.forEach((v: unknown) => trackDeep(v, seen));
  } else if (isPlainObjectLike(value)) {
    for (const key in value) trackDeep((value as Record<string, unknown>)[key], seen);
    for (const key of Object.getOwnPropertySymbols(value)) {
      if (Object.prototype.propertyIsEnumerable.call(value, key)) {
        trackDeep((value as Record<symbol, unknown>)[key], seen);
      }
    }
  }
}

function isPlainObjectLike(value: object): boolean {
  return Object.prototype.toString.call(value) === "[object Object]";
}

/** An event of the DOM or of a framework: `rebase` as a click handler. */
function isEvent(value: unknown): boolean {
  return typeof (value as { preventDefault?: unknown } | null)?.preventDefault === "function";
}

/**
 * Whether `value` can be a container `{ value }` of this form's data, and not a bare row or
 * the answer of a request. `data` is the form's own container.
 */
function isContainerFor(
  value: unknown,
  data: Record<string, unknown>,
  def: FormDef,
): value is Record<string, unknown> {
  // An own key: what the prototype has (a ref's `value`), a clone would lack.
  if (typeof value !== "object" || value === null || !Object.keys(value).includes("value")) {
    return false;
  }
  return isDataFor((value as Record<string, unknown>).value, data.value, def);
}

/**
 * Whether `held` can be data of the form of `def`, whose data is `current`. For the type of an
 * object by its keys, for that of an array by being one; any other type takes anything.
 */
export function isDataFor(held: unknown, current: unknown, def: FormDef): boolean {
  const type = def.type.type;
  if (type.kind !== "object") return type.kind !== "array" || Array.isArray(held);
  // No row at all is the content of a form without data only.
  if (held === undefined || held === null) return (current ?? null) === null;
  if (typeof held !== "object" || Array.isArray(held)) return false;
  const keys = Object.keys(held);
  return (
    keys.length === 0 || type.propsPatterns.length > 0 || keys.some((key) => type.props.has(key))
  );
}

/** The wrapped container with its domain value de-proxied. */
function rawContainer(data: Record<string, unknown>): Record<string, unknown> {
  const raw = toRaw(data);
  return isProxy(raw.value) ? { ...raw, value: toRaw(raw.value) } : raw;
}

function sameMembers(a: Set<string>, b: Set<string>): boolean {
  if (a.size !== b.size) return false;
  for (const k of a) if (!b.has(k)) return false;
  return true;
}
