import { stableValueKey } from "@atscript/ui";
import type { AggregateQuery } from "@uniqu/core";
import type { ReactiveTableState } from "../types";

type Row = Record<string, unknown>;

export interface AskOptions {
  /** A request under way answers only one of the same epoch: after a refresh it is too old. */
  epoch: string;
  /** Cancels the request once nobody waits for it any more. */
  signal: AbortSignal;
  /** Nothing on the page shows it, so of several failures one after the other only the first is told. */
  silent: boolean;
}

/** The requests of the grouped parts of one table: the same one at the same time is sent once. */
export interface RequestShare {
  /** Refreshes a part has asked for by itself. */
  refreshes: number;
  ask: (query: AggregateQuery, options: AskOptions) => Promise<readonly Row[]>;
}

interface Running {
  answer: Promise<readonly Row[]>;
  users: number;
  abort: AbortController;
}

const shares = new WeakMap<ReactiveTableState, RequestShare>();

export function requestShareOf(state: ReactiveTableState): RequestShare {
  let share = shares.get(state);
  if (!share) shares.set(state, (share = createRequestShare(state)));
  return share;
}

export const toError = (error: unknown): Error =>
  error instanceof Error ? error : new Error(String(error));

function createRequestShare({ grouped }: ReactiveTableState): RequestShare {
  const running = new Map<string, Running>();
  let hasFailed = false;

  function send(key: string, query: AggregateQuery, silent: boolean): Running {
    const abort = new AbortController();
    const answer = grouped.aggregate(query, { signal: abort.signal });
    const one: Running = { answer, users: 0, abort };
    running.set(key, one);
    answer.then(
      () => {
        hasFailed = false;
        forget(key, one);
      },
      (error) => {
        forget(key, one);
        if (abort.signal.aborted) return;
        if (!silent || !hasFailed)
          grouped.reportError(toError(error), silent ? "refresh" : "query");
        hasFailed = true;
      },
    );
    return one;
  }

  function forget(key: string, one: Running): void {
    if (running.get(key) === one) running.delete(key);
  }

  return {
    refreshes: 0,
    async ask(query, { epoch, signal, silent }) {
      signal.throwIfAborted();
      // The order of `$sort` counts, that of other keys does not.
      const order = Object.keys(query.controls.$sort ?? {});
      const key = [epoch, order, stableValueKey(query)].join(" ");
      const one = running.get(key) ?? send(key, query, silent);
      one.users++;
      signal.addEventListener(
        "abort",
        () => {
          if (--one.users > 0) return;
          forget(key, one);
          one.abort.abort();
        },
        { once: true },
      );
      return one.answer;
    },
  };
}
