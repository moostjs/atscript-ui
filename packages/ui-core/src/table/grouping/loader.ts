import type { AggregateQuery } from "@uniqu/core";
import {
  computed,
  ref,
  shallowRef,
  type ComputedRef,
  type ShallowRef,
  type Unit,
} from "../../reactivity";
import type { ReactiveTableState } from "../types";
import { requestShareOf, toError } from "./request-share";
import { createRounds, type Round, type RoundsOptions } from "./rounds";

type Row = Record<string, unknown>;

/** What a part of the page asks for; `key` names it. */
export interface Asked {
  key: string;
  /** The zone and the first day of the week count. */
  hasPeriods: boolean;
}

export interface LoaderOptions<A extends Asked, T> {
  /** `null`: nothing. */
  asked: () => A | null;
  /** All of it, in as many queries as it takes. */
  load: (
    what: A,
    round: Round,
    ask: (query: AggregateQuery) => Promise<readonly Row[]>,
  ) => Promise<T>;
  /** It is there: `page` has it. */
  onLoaded?: (page: T, what: A, round: Round) => void;
  /** A request has ended, with numbers or without. */
  onLanded?: () => void;
}

/** Holds what one part of a page shows, and replaces it as a whole. */
export interface Loader<T> {
  /** While newer ones load, the numbers of before; `null` before the first and after an error. */
  page: ShallowRef<T | null>;
  /**
   * Also before the first numbers, and while a change still waits for the next one. Not during a
   * silent refresh.
   */
  loading: ComputedRef<boolean>;
  /** The numbers there are will be replaced: newer ones are on their way. */
  outdated: ComputedRef<boolean>;
  /** Why there are no numbers. */
  error: ShallowRef<Error | null>;
  run: (round: Round | null) => void;
  /** Cancels what is under way. */
  drop: () => void;
  /** Whether `page` was loaded for the round. */
  isOf: (round: Round) => boolean;
  /**
   * Whether numbers for the round are still to come. `isWanted`: the user waits for them, so that
   * they are asked for again when a silent refresh has failed, and an error is shown.
   */
  isComing: (round: Round, isWanted: boolean) => boolean;
}

export function createLoader<A extends Asked, T>(
  state: ReactiveTableState,
  opts: LoaderOptions<A, T>,
): Loader<T> {
  const share = requestShareOf(state);
  const page = shallowRef<T | null>(null);
  /** What `page` was asked for. */
  const pageKey = shallowRef<string>();
  const error = shallowRef<Error | null>(null);
  const busy = ref<false | "silent" | "loud">(false);
  let load: { signature: string; abort: AbortController } | undefined;
  let loadedFor: string | undefined;
  /** The round of `page`: after a silent refresh that failed, an older one than in `loadedFor`. */
  let pageRound: string | undefined;

  function drop(): void {
    load?.abort.abort();
    load = undefined;
    busy.value = false;
  }

  const signatureOf = (round: Round, what: A) =>
    [round.signature, what.hasPeriods && round.clockKey, what.key].join(" ");

  async function ask(what: A, round: Round, signature: string): Promise<void> {
    drop();
    const silent = round.silent && page.value !== null;
    const mine = { signature, abort: new AbortController() };
    load = mine;
    busy.value = silent ? "silent" : "loud";
    let next: T | null = null;
    let failure: Error | null = null;
    try {
      const { signal } = mine.abort;
      next = await opts.load(what, round, (query) =>
        share.ask(query, { epoch: round.epoch, silent, isInner: false, signal }),
      );
    } catch (err) {
      failure = toError(err);
    }
    if (load !== mine) return;
    load = undefined;
    loadedFor = signature;
    // After a silent refresh that failed the numbers stay.
    if (next || busy.value === "loud") {
      page.value = next;
      pageKey.value = what.key;
      pageRound = round.signature;
      error.value = failure;
    }
    if (next) opts.onLoaded?.(next, what, round);
    busy.value = false;
    opts.onLanded?.();
  }

  const isBehind = computed(() => {
    const what = opts.asked();
    return page.value !== null && what !== null && what.key !== pageKey.value;
  });
  const { waiting, isHeld } = state.grouped;
  const loading = computed(
    () => waiting.value || busy.value === "loud" || (isBehind.value && !isHeld.value),
  );
  return {
    page,
    loading,
    outdated: computed(() => loading.value && page.value !== null),
    error,
    run(round) {
      const what = opts.asked();
      if (!round || !what) {
        drop();
        page.value = null;
        error.value = null;
        loadedFor = undefined;
        return;
      }
      const signature = signatureOf(round, what);
      if (load?.signature === signature) return;
      // What is under way is for a filter or for totals that were taken back.
      if (loadedFor === signature) drop();
      else void ask(what, round, signature);
    },
    drop,
    isOf: (round) => round.signature === pageRound,
    isComing(round, isWanted) {
      if (load) {
        if (isWanted) busy.value = "loud";
        return true;
      }
      const what = opts.asked();
      if (!isWanted || !what || !page.value || pageRound === round.signature) return false;
      void ask(what, { ...round, silent: false }, signatureOf(round, what));
      return true;
    },
  };
}

/** Loads a part with each change of its rows and of what it asks for, and by `refresh`. */
export function createLoads(
  state: ReactiveTableState,
  { run, drop, loading }: Pick<Loader<unknown>, "run" | "drop" | "loading">,
  opts: Pick<RoundsOptions, "scope" | "also">,
): Unit & { refresh: () => void } {
  const share = requestShareOf(state);
  const rounds = createRounds(state, { ...opts, isAwaited: () => loading.value, run, drop });
  return {
    refresh() {
      share.refreshes++;
      rounds.now();
    },
    start: () => rounds.start(),
  };
}
