import {
  DEV,
  levelKey,
  selectionSignature,
  type PeriodClock,
  type SelectionQuery,
  type TableGrouping,
} from "@atscript/ui-table";
import { watch, type Unit } from "../../reactivity";
import { FILTER_DEBOUNCE_MS } from "../table-state";
import type { ReactiveTableState } from "../types";
import { requestShareOf, type RequestShare } from "./request-share";

/** A user who steps through the functions of a total has not chosen yet. */
const STEP_MS = 400;

/** What the numbers of a part are loaded for. */
export interface Round {
  scope: SelectionQuery;
  clock: PeriodClock;
  /** Names the clock, for the parts with periods. */
  clockKey: string;
  /** Names the scope. */
  scopeKey: string;
  /** Names the scope and the refresh: with another one, all numbers are old. */
  signature: string;
  epoch: string;
  /** It brings newer numbers for the same: nothing on the page tells of it. */
  silent: boolean;
  /**
   * Only what was read before this time is old, or is missing; `undefined`: all is. With
   * `DEVICE_ONLY` an error stays, too.
   */
  since?: number;
}

/** What names a round for these rows. */
export function roundOf(
  scope: SelectionQuery,
  epoch: string,
): Pick<Round, "scope" | "scopeKey" | "signature"> {
  const scopeKey = selectionSignature(scope);
  return { scope, scopeKey, signature: `${epoch} ${scopeKey}` };
}

/** Names the refreshes so far. */
export const epochOf = (
  { refreshes }: ReactiveTableState["grouped"],
  share: RequestShare,
): string => `${refreshes.value.all}.${share.refreshes}`;

export interface RoundsOptions {
  /** Which rows; by default those of the table. */
  scope?: () => SelectionQuery;
  /** What else the part loads by, as text. */
  also: () => string;
  /** The user waits for numbers: a silent refresh in between is not silent. */
  isAwaited: () => boolean;
  /** Loads what is missing for the round; `null`: the table has no grouping, or not yet, or no totals. */
  run: (round: Round | null) => void;
  /** It has stopped for good, or the table is held back: cancels what is under way. */
  drop: () => void;
}

/**
 * Tells a part of a table with totals when to load: once the table is ready, then with each change
 * of the scope, of the clock and of what the part shows, and with each refresh. A filter or a search
 * being typed waits, as it does for the rows, and so do the totals while only their functions
 * change, until the change is said to be finished (`grouped.settle`).
 */
export interface Rounds extends Unit {
  /** Starts a round now, with a change that still waits. */
  now: () => void;
  isRunning: () => boolean;
}

export function createRounds(state: ReactiveTableState, opts: RoundsOptions): Rounds {
  const { grouped } = state;
  const share = requestShareOf(state);
  const scopeOf = opts.scope ?? (() => grouped.scope());
  let isRunning = false;
  /** What the last round was for. */
  let last: { scope: string; also: string } | undefined;

  const read = () => {
    if (grouped.isHeld.value) return HELD;
    return grouped.ready.value && !grouped.hasNoTotals.value
      ? {
          scope: selectionSignature(scopeOf()),
          typed: grouped.typed(),
          settled: grouped.settled.value,
          clock: clockKeyOf(grouped.clock.value),
          refreshes: grouped.refreshes.value,
          also: opts.also(),
          grouping: state.grouping.value,
        }
      : null;
  };

  let timer: ReturnType<typeof setTimeout> | undefined;
  const stopWaiting = () => clearTimeout(timer);
  function wait(ms: number): void {
    stopWaiting();
    timer = setTimeout(() => go(false), ms);
  }

  function go(isSilent: boolean, since?: number): void {
    stopWaiting();
    if (!isRunning || grouped.isHeld.value || !grouped.ready.value) return;
    if (grouped.hasNoTotals.value) return;
    const scope = scopeOf();
    const clock = grouped.clock.value;
    const epoch = epochOf(grouped, share);
    const { scopeKey: name, signature } = roundOf(scope, epoch);
    const also = opts.also();
    const isSame = last?.scope === name && last.also === also;
    last = { scope: name, also };
    opts.run({
      scope,
      clock,
      clockKey: clockKeyOf(clock),
      scopeKey: name,
      signature,
      epoch,
      silent: isSilent && isSame && !opts.isAwaited(),
      since,
    });
  }

  return {
    now: () => go(false),
    isRunning: () => isRunning,
    start() {
      isRunning = true;
      grouped.explain();
      /** What was read last, but for the time the table was held back. */
      let prev: Exclude<ReturnType<typeof read>, typeof HELD> | undefined;
      const stop = watch(
        read,
        (next, before) => {
          if (next === HELD) {
            stopWaiting();
            opts.drop();
            return;
          }
          const known = prev;
          prev = next;
          if (!next) {
            stopWaiting();
            last = undefined;
            opts.run(null);
            return;
          }
          // Held back, a change has waited already, and what was under way is to be asked for again.
          if (!known || before === HELD) return go(false);
          const { all, loud, since } = next.refreshes;
          const isRefresh = all !== known.refreshes.all;
          const isSame = next.also === known.also;
          if (!isRefresh && next.clock === known.clock) {
            const isSettled = next.settled !== known.settled;
            // Settled, a change of before may still wait here.
            const base = isSettled ? last : known;
            if (next.scope === base?.scope && next.also === base.also) return;
            const isTyped = next.typed.some((model, i) => model !== known.typed[i]);
            // A filter of the app does not wait, and another total does not either.
            const isUnfinished =
              (next.scope === known.scope || isTyped) &&
              (isSame || isStep(known.grouping, next.grouping));
            if (isUnfinished && !isSettled && !grouped.isRestoring()) {
              return wait(isSame ? FILTER_DEBOUNCE_MS : STEP_MS);
            }
          }
          const isQuiet = isRefresh && loud === known.refreshes.loud;
          const isSilent = isQuiet && isSame && next.clock === known.clock;
          go(isSilent, isSilent && next.scope === known.scope ? since : undefined);
        },
        { immediate: true },
      );
      return () => {
        isRunning = false;
        stop();
        stopWaiting();
        // Unless it starts again at once, as StrictMode does.
        queueMicrotask(() => {
          if (!isRunning) opts.drop();
        });
      };
    },
  };
}

const HELD = "held";

/** Whether totals have other functions, and nothing else has changed. */
function isStep(from: TableGrouping | null, to: TableGrouping | null): boolean {
  if (!from || !to || from.totals.length !== to.totals.length) return false;
  if (from.by.map(levelKey).join() !== to.by.map(levelKey).join()) return false;
  let isOther = false;
  for (const [i, { field, fn }] of from.totals.entries()) {
    const now = to.totals[i]!;
    if (now.field !== field) return false;
    isOther ||= now.fn !== fn;
  }
  return isOther;
}

export const clockKeyOf = ({ timeZone, weekStart }: PeriodClock): string =>
  `${timeZone ?? ""} ${weekStart ?? ""}`;

const DEFAULT_GROUPS = 50;
/** The groups of a request stand in the address of the next one, which cannot be of any length. */
const MAX_GROUPS = 100;
let isCapTold = false;

/** How many groups a request asks for. */
export function pageSizeOf(asked = DEFAULT_GROUPS): number {
  if (DEV && asked > MAX_GROUPS && !isCapTold) {
    isCapTold = true;
    console.warn(
      `[atscript-ui] ${asked} groups at once are too many: a request asks for ${MAX_GROUPS} at most.`,
    );
  }
  return Math.min(MAX_GROUPS, Math.max(1, Math.trunc(asked)));
}
