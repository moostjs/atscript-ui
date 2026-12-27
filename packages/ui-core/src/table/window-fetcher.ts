import { ref, shallowRef, type Ref, type ShallowRef, type Unit } from "../reactivity";
import {
  blockStartFor,
  debounce,
  pageAlignedBlocksFor,
  planFetch,
  walkBackwardAbsorb,
  walkForwardAbsorb,
  type FetchPlan,
} from "@atscript/ui-table";
import type { TableDef } from "@atscript/ui";
import type { PageResult } from "@atscript/db-client";
import type { Uniquery } from "@uniqu/core";
import type { QueryErrorKind } from "./types";
import { createWatcher } from "../units";

type Row = Record<string, unknown>;

/** A page of rows; `more`: `count` is only a lower bound — the source reports no total, and rows follow. */
export type LoadedPage = PageResult<Row> & { more?: boolean };

type Settlement =
  | { kind: "ok"; gen: number; firstIndex: number; page: LoadedPage }
  | { kind: "err"; gen: number; firstIndex: number; error: Error; sourceKind: QueryErrorKind };

export interface WindowFetcherInputs {
  blockSize: number;
  dragReleaseDebounceMs: number;
  tableDef: ShallowRef<TableDef | null>;
  totalCount: Ref<number>;
  /** `false` while `totalCount` is only a lower bound. */
  totalCountKnown: Ref<boolean>;
  results: ShallowRef<Row[]>;
  resultsStart: Ref<number>;
  queryingNext: Ref<boolean>;
  getGeneration: () => number;
  isQueryBlocked: () => boolean;
  buildCurrentQuery: () => Uniquery;
  dispatchPages: (query: Uniquery, page: number, size: number) => Promise<LoadedPage>;
  reportError: (error: Error, kind: QueryErrorKind) => void;
  /** A block has come. */
  onLoaded: (page: LoadedPage) => void;
  /** `error` as the row in its place shows it. */
  shownError: (error: Error) => Error;
}

/** Loads the rows the viewport shows while started; a stop holds back a pending jump. */
export interface WindowFetcher extends Unit {
  windowCache: ShallowRef<Map<number, Row>>;
  windowLoading: ShallowRef<Set<number>>;
  errors: ShallowRef<Map<number, Error>>;
  topIndex: Ref<number>;
  viewportRowCount: Ref<number>;
  dataAt: (absIdx: number) => Row | undefined;
  loadingAt: (absIdx: number) => boolean;
  errorAt: (absIdx: number) => Error | null;
  loadRange: (skip: number, limit: number) => Promise<void>;
  queryNext: () => void;
  /** Drop any settlements still in the queue. Called by `runQuery` before
   * dispatching so any in-flight blocks for the prior generation can't
   * leak into the new cache when their settlements arrive late. The
   * generation bump in `runQuery` already prevents that, but draining the
   * queue keeps memory tidy. Does NOT touch `windowCache`/`windowLoading`/
   * `errors` — those stay visible mid-flight so users see the prior data
   * until the new response lands. */
  clearSettlements: () => void;
  /** Wipe the windowed cache + per-block loading/error state + settlements.
   * Called by `invalidate`. */
  resetWindow: () => void;
  /** Forget which blocks this generation has requested. Called by `runQuery`
   * whenever it installs a new `windowCache`: a block that landed before the
   * query's own response is dropped with the old cache, and the top-up must be
   * free to ask for it again. */
  forgetRequested: () => void;
}

export function createWindowFetcher(inputs: WindowFetcherInputs): WindowFetcher {
  const {
    blockSize,
    dragReleaseDebounceMs,
    tableDef,
    totalCount,
    totalCountKnown,
    results,
    resultsStart,
    queryingNext,
    getGeneration,
    isQueryBlocked,
    buildCurrentQuery,
    dispatchPages,
    reportError,
    onLoaded,
    shownError,
  } = inputs;

  const windowCache = shallowRef<Map<number, Row>>(new Map());
  /** Per-block firstIndex values currently in flight. `loadingAt(absIdx)`
   * derives membership via `blockStartFor(absIdx, blockSize)`. */
  const windowLoading = shallowRef<Set<number>>(new Set());
  // Per-block errors keyed by `block.firstIndex`. shallowRef so reactive readers
  // (`errorAt` inside computeds) re-run on retry success / new failure.
  const errors = shallowRef<Map<number, Error>>(new Map());
  const topIndex = ref(0);
  const viewportRowCount = ref(0);

  // Coalesce per-block settlements: with M parallel blocks landing in the
  // same microtask, one Map/Set clone replaces M independent clones.
  const settlements: Settlement[] = [];
  let flushScheduled = false;

  function flushSettlements() {
    flushScheduled = false;
    if (settlements.length === 0) return;
    const currentGen = getGeneration();
    let applied = false;
    let nextCache = windowCache.value;
    let nextLoading = windowLoading.value;
    let nextErrors = errors.value;
    let nextTotal = totalCount.value;
    let known = totalCountKnown.value;

    for (const s of settlements) {
      if (s.gen !== currentGen) continue;
      if (!applied) {
        applied = true;
        nextCache = new Map(windowCache.value);
        nextLoading = new Set(windowLoading.value);
        nextErrors = new Map(errors.value);
      }
      nextLoading.delete(s.firstIndex);
      if (s.kind === "ok") {
        const { data, count, more } = s.page;
        onLoaded(s.page);
        for (let i = 0; i < data.length; i++) nextCache.set(s.firstIndex + i, data[i] as Row);
        nextErrors.delete(s.firstIndex);
        // A block with more rows behind it says only how many there are at least.
        if (!more) nextTotal = count;
        else if (!known) nextTotal = Math.max(nextTotal, count);
        known ||= !more;
      } else {
        nextErrors.set(s.firstIndex, shownError(s.error));
        reportError(s.error, s.sourceKind);
      }
    }
    settlements.length = 0;

    if (!applied) return;

    windowCache.value = nextCache;
    windowLoading.value = nextLoading;
    errors.value = nextErrors;
    totalCount.value = nextTotal;
    totalCountKnown.value = known;

    const fwd = walkForwardAbsorb(results.value, resultsStart.value, nextCache);
    const bwd = walkBackwardAbsorb(fwd.newResults, fwd.newResultsStart, nextCache);
    if (bwd.newResults !== results.value) {
      results.value = bwd.newResults;
      resultsStart.value = bwd.newResultsStart;
    }
  }

  function scheduleFlush() {
    if (flushScheduled) return;
    flushScheduled = true;
    queueMicrotask(flushSettlements);
  }

  // Blocks requested in the current generation, since the query's own cache
  // was installed (`forgetRequested`). The viewport watcher's top-up after a
  // block or query lands (no scroll) skips them, so a block the server cannot
  // fill — a short page, an error — is asked for once instead of in a loop. A
  // scroll or resize may still retry it.
  const requested = new Set<number>();
  let requestedGen = -1;

  function loadRangeInternal(
    skip: number,
    limit: number,
    kind: QueryErrorKind,
    retry = true,
  ): Promise<void> {
    if (isQueryBlocked()) return Promise.resolve();

    const blocks = pageAlignedBlocksFor(skip, limit, blockSize);
    if (blocks.length === 0) return Promise.resolve();

    const thisGen = getGeneration();
    if (requestedGen !== thisGen) {
      requested.clear();
      requestedGen = thisGen;
    }

    const cache = windowCache.value;
    const loading = windowLoading.value;
    const missing: typeof blocks = [];
    for (const b of blocks) {
      if (loading.has(b.firstIndex)) continue;
      if (!retry && requested.has(b.firstIndex)) continue;
      const end = b.firstIndex + blockSize;
      for (let idx = b.firstIndex; idx < end; idx++) {
        if (!cache.has(idx)) {
          missing.push(b);
          break;
        }
      }
    }
    if (missing.length === 0) return Promise.resolve();
    for (const b of missing) requested.add(b.firstIndex);

    const baseQuery = buildCurrentQuery();

    // Mark blocks as in-flight and clear any prior error so the cell renders
    // as a fresh skeleton instead of a permanent "errored" tile on retry.
    const nextLoading = new Set(windowLoading.value);
    const prevErrors = errors.value;
    let nextErrors = prevErrors;
    let errorsChanged = false;
    for (const b of missing) {
      nextLoading.add(b.firstIndex);
      if (prevErrors.has(b.firstIndex)) {
        if (!errorsChanged) {
          nextErrors = new Map(prevErrors);
          errorsChanged = true;
        }
        nextErrors.delete(b.firstIndex);
      }
    }
    windowLoading.value = nextLoading;
    if (errorsChanged) errors.value = nextErrors;

    const promises = missing.map(async (b) => {
      try {
        const page = await dispatchPages(baseQuery, b.page, blockSize);
        if (thisGen !== getGeneration()) return;
        settlements.push({
          kind: "ok",
          gen: thisGen,
          firstIndex: b.firstIndex,
          page,
        });
        scheduleFlush();
      } catch (err) {
        if (thisGen !== getGeneration()) return;
        const error = err instanceof Error ? err : new Error(String(err));
        settlements.push({
          kind: "err",
          gen: thisGen,
          firstIndex: b.firstIndex,
          error,
          sourceKind: kind,
        });
        scheduleFlush();
      }
    });

    return Promise.allSettled(promises).then(() => undefined);
  }

  function loadRange(skip: number, limit: number): Promise<void> {
    return loadRangeInternal(skip, limit, "loadRange");
  }

  function queryNext(): void {
    if (queryingNext.value) return;
    if (isQueryBlocked()) return;
    queryingNext.value = true;
    const skip = resultsStart.value + results.value.length;
    // 0 is what the total says before the first query, too.
    const total = totalCountKnown.value && totalCount.value > 0 ? totalCount.value : Infinity;
    void loadRangeInternal(skip, Math.min(blockSize, total - skip), "queryNext").finally(() => {
      queryingNext.value = false;
    });
  }

  function dataAt(absIdx: number): Row | undefined {
    return windowCache.value.get(absIdx);
  }
  function loadingAt(absIdx: number): boolean {
    if (blockSize <= 0) return false;
    return windowLoading.value.has(blockStartFor(absIdx, blockSize));
  }
  function errorAt(absIdx: number): Error | null {
    if (blockSize <= 0) return null;
    return errors.value.get(blockStartFor(absIdx, blockSize)) ?? null;
  }

  function clearSettlements(): void {
    settlements.length = 0;
  }
  function resetWindow(): void {
    settlements.length = 0;
    windowCache.value = new Map();
    windowLoading.value = new Set();
    errors.value = new Map();
  }

  // Viewport watcher — gates on tableDef (not queryDetected) because a window-mode
  // renderer's mount-time ResizeObserver may write `viewportRowCount` before
  // auto-bootstrap fires. `jump` plans debounce on the user's drag-release settle
  // position; `steady` plans dispatch immediately and rely on cache+in-flight dedupe.
  //
  // It also re-plans when rows or the count land (`windowCache` / `totalCount`):
  // the first query, and every re-query after a filter / sort / search, fetches
  // one block, so a viewport taller than a block — or the read-ahead buffer past
  // it — would otherwise stay skeleton rows until the user scrolled. Those
  // re-plans pass `retry: false` (see `requested`).
  let pendingJumpPlan: FetchPlan | null = null;
  let pendingJumpRetry = false;
  const debouncedJumpDispatch = debounce(() => {
    const plan = pendingJumpPlan;
    const retry = pendingJumpRetry;
    pendingJumpPlan = null;
    pendingJumpRetry = false;
    if (plan) void loadRangeInternal(plan.skip, plan.limit, "loadRange", retry);
  }, dragReleaseDebounceMs);
  const prefetchBuffer = Math.max(1, Math.floor(blockSize / 4));

  function cancelPendingJump(): void {
    debouncedJumpDispatch.cancel();
    pendingJumpPlan = null;
    pendingJumpRetry = false;
  }

  const viewportWatcher = createWatcher(
    [
      () => topIndex.value,
      () => viewportRowCount.value,
      () => windowCache.value,
      () => totalCount.value,
    ],
    ([top, viewport, cache, total], [prevTop, prevViewport]) => {
      if (tableDef.value === null) return;
      if (viewport <= 0) return;
      const plan = planFetch({
        top,
        viewport,
        totalCount: total,
        cache,
        blockSize,
        buffer: prefetchBuffer,
      });
      const retry = top !== prevTop || viewport !== prevViewport;
      // The user scrolled away from a pending jump's position: drop it.
      if (retry && plan?.mode !== "jump" && pendingJumpPlan !== null) cancelPendingJump();
      if (plan === null) return;
      if (plan.mode === "jump") {
        const armed = pendingJumpPlan !== null;
        pendingJumpPlan = plan;
        pendingJumpRetry ||= retry;
        // Only a scroll or resize restarts the drag-release wait: rows landing
        // meanwhile must not push a pending jump back.
        if (retry || !armed) debouncedJumpDispatch();
      } else {
        // The block-keyed loading set already dedupes in `loadRangeInternal`,
        // but bailing here also avoids rebuilding `baseQuery` on every tick.
        if (windowLoading.value.has(blockStartFor(plan.skip, blockSize))) return;
        void loadRangeInternal(plan.skip, plan.limit, "loadRange", retry);
      }
    },
  );

  return {
    windowCache,
    windowLoading,
    errors,
    topIndex,
    viewportRowCount,
    dataAt,
    loadingAt,
    errorAt,
    loadRange,
    queryNext,
    clearSettlements,
    resetWindow,
    forgetRequested: () => requested.clear(),
    start() {
      const stop = viewportWatcher.start();
      // A jump the last stop held back.
      if (pendingJumpPlan !== null) debouncedJumpDispatch();
      return () => {
        stop();
        debouncedJumpDispatch.cancel();
      };
    },
  };
}
