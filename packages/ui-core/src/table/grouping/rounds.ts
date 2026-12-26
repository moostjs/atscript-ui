import {
  DEV,
  debounce,
  selectionSignature,
  type PeriodClock,
  type SelectionQuery,
} from "@atscript/ui-table";
import { watch, type Unit } from "../../reactivity";
import { FILTER_DEBOUNCE_MS } from "../table-state";
import type { ReactiveTableState } from "../types";
import { requestShareOf } from "./request-share";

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
}

/** What names a round for these rows. */
export function roundOf(
  scope: SelectionQuery,
  epoch: string,
): Pick<Round, "scope" | "scopeKey" | "signature"> {
  const scopeKey = selectionSignature(scope);
  return { scope, scopeKey, signature: `${epoch} ${scopeKey}` };
}

export interface RoundsOptions {
  /** Which rows; by default those of the table. */
  scope?: () => SelectionQuery;
  /** What else the part loads by, as text. */
  also: () => string;
  /** The user waits for numbers: a silent refresh in between is not silent. */
  isAwaited: () => boolean;
  /** Loads what is missing for the round; `null`: the table has no grouping, or not yet. */
  run: (round: Round | null) => void;
  /** It has stopped for good, or the table is held back: cancels what is under way. */
  drop: () => void;
}

/**
 * Tells a part of a table with totals when to load: once the table is ready, then with each change
 * of the scope, of the clock and of what the part shows, and with each refresh. A filter or a search
 * being typed waits, as it does for the rows, until it is said to be finished.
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
  /** The scope of the last round. */
  let last: string | undefined;

  const read = () => {
    if (grouped.isHeld.value) return HELD;
    return grouped.ready.value
      ? {
          scope: selectionSignature(scopeOf()),
          typed: grouped.typed(),
          settled: grouped.settled.value,
          clock: clockKeyOf(grouped.clock.value),
          refreshes: grouped.refreshes.value,
          also: opts.also(),
        }
      : null;
  };

  function go(isSilent: boolean): void {
    later.cancel();
    if (!isRunning || grouped.isHeld.value || !grouped.ready.value) return;
    const scope = scopeOf();
    const clock = grouped.clock.value;
    const epoch = `${grouped.refreshes.value.all}.${share.refreshes}`;
    const { scopeKey: name, signature } = roundOf(scope, epoch);
    const silent = isSilent && name === last && !opts.isAwaited();
    last = name;
    opts.run({
      scope,
      clock,
      clockKey: clockKeyOf(clock),
      scopeKey: name,
      signature,
      epoch,
      silent,
    });
  }
  const later = debounce(() => go(false), FILTER_DEBOUNCE_MS);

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
            later.cancel();
            opts.drop();
            return;
          }
          const known = prev;
          prev = next;
          if (!next) {
            later.cancel();
            last = undefined;
            opts.run(null);
            return;
          }
          // Held back, a change has waited already, and what was under way is to be asked for again.
          if (!known || before === HELD) return go(false);
          const isSame = next.clock === known.clock && next.also === known.also;
          const { all, loud } = next.refreshes;
          if (isSame && all === known.refreshes.all) {
            const isSettled = next.settled !== known.settled;
            // Settled, a change of before may still wait here.
            if (next.scope === (isSettled ? last : known.scope)) return;
            // A filter of the app does not wait.
            const isTyped = next.typed.some((model, i) => model !== known.typed[i]);
            if (isTyped && !isSettled && !grouped.isRestoring()) return later();
          }
          go(isSame && all !== known.refreshes.all && loud === known.refreshes.loud);
        },
        { immediate: true },
      );
      return () => {
        isRunning = false;
        stop();
        later.cancel();
        // Unless it starts again at once, as StrictMode does.
        queueMicrotask(() => {
          if (!isRunning) opts.drop();
        });
      };
    },
  };
}

const HELD = "held";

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
