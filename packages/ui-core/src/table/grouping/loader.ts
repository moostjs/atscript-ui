import type { AggregateQuery } from "@uniqu/core";
import {
  computed,
  ref,
  shallowRef,
  type ComputedRef,
  type ShallowRef,
  type Unit,
} from "../../reactivity";
import {
  ageOf,
  DEVICE_ONLY,
  isByLoss,
  isSince,
  oldestOf,
  shownError,
  type DataAge,
} from "../../network";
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
  /** How old those of `page` are. */
  age: ComputedRef<DataAge | undefined>;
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
  const age = shallowRef<DataAge>();
  /** What the numbers of `page` are, whenever they were asked for. */
  let pagePlace = "";
  /** The last numbers, while others cannot be loaded without a connection: the user may go back. */
  let kept:
    | { page: T; key: string | undefined; place: string; age: DataAge | undefined }
    | undefined;
  let load: { signature: string; abort: AbortController } | undefined;
  let loadedFor: string | undefined;
  /** The round of `page`: after a silent refresh that failed, an older one than in `loadedFor`. */
  let pageRound: string | undefined;

  function drop(): void {
    load?.abort.abort();
    load = undefined;
    busy.value = false;
  }

  const signatureOf = (round: Round, what: A, of = round.signature) =>
    [of, what.hasPeriods && round.clockKey, what.key].join(" ");

  /** Whether the numbers for `place` are there although the server gave no answer. */
  function keep(place: string, round: Round): boolean {
    if (page.value !== null && pagePlace !== place) {
      kept = { page: page.value, key: pageKey.value, place: pagePlace, age: age.value };
    } else if (page.value === null && kept?.place === place) {
      page.value = kept.page;
      pageKey.value = kept.key;
      pagePlace = place;
      age.value = kept.age;
    }
    if (page.value === null || pagePlace !== place) return false;
    pageRound = round.signature;
    error.value = null;
    markOld();
    return true;
  }
  function markOld(): void {
    if (age.value) age.value = { ...age.value, isOld: true };
  }

  /** Whether what is there for `place` need not be read for the round: it has come since the loss. */
  const isRead = (place: string, { since }: Round) =>
    pagePlace === place &&
    (error.value
      ? since === DEVICE_ONLY && !load
      : page.value !== null && isSince(age.value, since));

  async function ask(what: A, round: Round, signature: string): Promise<void> {
    drop();
    const silent = round.silent && page.value !== null;
    const mine = { signature, abort: new AbortController() };
    load = mine;
    busy.value = silent ? "silent" : "loud";
    let next: T | null = null;
    let failure: Error | null = null;
    const answers: DataAge[] = [];
    try {
      const { signal } = mine.abort;
      next = await opts.load(what, round, async (query) => {
        const rows = await share.ask(query, { epoch: round.epoch, silent, signal });
        answers.push(ageOf(rows));
        return rows;
      });
    } catch (err) {
      failure = toError(err);
    }
    if (load !== mine) return;
    load = undefined;
    loadedFor = signature;
    const place = signatureOf(round, what, round.scopeKey);
    const isCut = failure !== null && isByLoss(failure);
    // After a silent refresh that failed the numbers stay.
    if (next || busy.value === "loud") {
      if (!isCut || !keep(place, round)) {
        page.value = next;
        pageKey.value = what.key;
        pageRound = round.signature;
        pagePlace = place;
        error.value = failure && shownError(failure, state.textOptions.value.t!);
        age.value = next ? oldestOf(answers) : undefined;
        if (next) kept = undefined;
      }
    } else if (isCut) markOld();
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
    age: computed(() => (page.value === null ? undefined : age.value)),
    run(round) {
      const what = opts.asked();
      if (!round || !what) {
        drop();
        page.value = null;
        error.value = null;
        kept = undefined;
        loadedFor = undefined;
        return;
      }
      const signature = signatureOf(round, what);
      if (load?.signature === signature) return;
      // What is under way is for a filter or for totals that were taken back.
      if (loadedFor === signature) drop();
      else if (isRead(signatureOf(round, what, round.scopeKey), round)) {
        drop();
        loadedFor = signature;
        pageRound = round.signature;
      } else void ask(what, round, signature);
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

/**
 * `error` of a part that shows totals, or why the table does not even know its fields: `refresh` then
 * asks for those.
 */
export const orUnknown = (
  { grouped, grouping, metadataError }: ReactiveTableState,
  error: () => Error | null,
): ComputedRef<Error | null> =>
  computed(() => error() ?? (grouped.isOn.value && !grouping.value ? metadataError.value : null));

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
      if (state.grouped.reload()) return;
      share.refreshes++;
      rounds.now();
    },
    start: () => rounds.start(),
  };
}
