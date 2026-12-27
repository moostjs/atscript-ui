import { stableValueKey } from "@atscript/ui";
import { DEFAULT_EXPORT_CONCURRENCY, type TotalsGroup } from "@atscript/ui-table";
import type { AggregateQuery } from "@uniqu/core";
import { shallowRef, type ShallowRef } from "../../reactivity";
import { serverWaitOf } from "../server-wait";
import type { ReactiveTableState } from "../types";
import type { Round } from "./rounds";

type Row = Record<string, unknown>;

/**
 * Requests that go together, for the groups in groups: there can be a hundred of them, and a server
 * may refuse so many in a second. What waits is sent in one tick, `size` at most, so that a client
 * that makes one request of the calls made together, such as a `$batch` of OData, can do so.
 */
export interface Lane {
  size: number;
  running: number;
}
export const createLane = (size = DEFAULT_EXPORT_CONCURRENCY): Lane => ({
  size: Math.max(1, Math.floor(size) || 1),
  running: 0,
});

export interface AskOptions<T = readonly Row[]> {
  /** A request under way answers only one of the same epoch: after a refresh it is too old. */
  epoch: string;
  /** Cancels the request once nobody waits for it any more. */
  signal: AbortSignal;
  /** Nothing on the page shows it, so of several failures one after the other only the first is told. */
  silent: boolean;
  /** Missing: for the groups at the top or the totals over all rows, which go first. */
  lane?: Lane;
  /** `false`: whoever asks tells of a failure. Only for an `epoch` of its own. */
  isReported?: boolean;
  /** Single rows in place of totals: the query alone does not say how many. */
  page?: { size: number; load: (options: { signal: AbortSignal }) => Promise<T> };
}

/** In all: the rows, and the rest of the page, need room as well. */
const MAX_AT_ONCE = 6;
/** Each filter has its own. */
const MAX_KEPT = 50;

/**
 * The requests of the grouped parts of one table: the same one at the same time is sent once, and
 * only so many at a time.
 */
export interface RequestShare {
  /**
   * Reads the groups at the top and the totals over all rows as they are on the page; `undefined`
   * while no part shows groups.
   */
  shown: ShallowRef<(() => { groups: TotalsGroup[]; all: TotalsGroup | undefined }) | undefined>;
  /** Refreshes a part has asked for by itself. */
  refreshes: number;
  /** For the groups that are open on the page. */
  open: Lane;
  ask: <T = readonly Row[]>(query: AskedQuery, options: AskOptions<T>) => Promise<T>;
  /** The currencies or units of the rows of a round, by the fields that hold them. */
  refs: {
    get: (round: Pick<Round, "signature">, fields: readonly string[]) => Row[] | undefined;
    set: (round: Pick<Round, "signature">, fields: readonly string[], list: Row[]) => void;
  };
}

type AskedQuery = Pick<AggregateQuery, "filter"> & {
  controls: AggregateQuery["controls"] | object;
};

interface Request {
  answer: Promise<unknown>;
  users: number;
  silent: boolean;
  lane: Lane | undefined;
  /** Sends it, when its turn has come. */
  send: () => void;
  cancel: () => void;
}

const shares = new WeakMap<ReactiveTableState, RequestShare>();

export function requestShareOf(state: ReactiveTableState): RequestShare {
  let share = shares.get(state);
  if (!share) shares.set(state, (share = createRequestShare(state)));
  return share;
}

export const toError = (error: unknown): Error =>
  error instanceof Error ? error : new Error(String(error));

function createRequestShare(state: ReactiveTableState): RequestShare {
  const { grouped } = state;
  const serverWait = serverWaitOf(state);
  // After an abort the others are often cancelled, too.
  serverWait.onEnd(() => queueMicrotask(sendNext));
  /** Those that have no answer yet. */
  const requests = new Map<string, Request>();
  /** Those of them that are not sent yet, in their order. */
  const waiting = new Set<Request>();
  let running = 0;
  let isPlanned = false;
  let hasFailed = false;
  const refs = new Map<string, Row[]>();
  const refsKey = ({ signature }: Pick<Round, "signature">, fields: readonly string[]) =>
    JSON.stringify([signature, fields]);

  function sendNext(): void {
    if (serverWait.isWaiting()) return;
    for (const one of waiting) {
      if (running >= MAX_AT_ONCE) return;
      if (!one.lane) send(one);
    }
    // Once all that is asked for in this tick is here.
    if (waiting.size === 0 || isPlanned) return;
    isPlanned = true;
    queueMicrotask(() => {
      isPlanned = false;
      sendLanes();
    });
  }

  function sendLanes(): void {
    if (serverWait.isWaiting()) return;
    const lanes = new Map<Lane, Request[]>();
    for (const one of waiting) {
      // Those that go first wait for room themselves.
      if (!one.lane) return;
      lanes.set(one.lane, [...(lanes.get(one.lane) ?? []), one]);
    }
    for (const [lane, all] of lanes) {
      const next = all.slice(0, lane.size);
      // All of it as soon as there is room, else a whole bundle after the one before.
      if (lane.running > 0 && lane.running + all.length > lane.size) continue;
      const others = running - lane.running;
      if (others > 0 && running + next.length > MAX_AT_ONCE) continue;
      for (const one of next) send(one);
    }
  }

  function send(one: Request): void {
    waiting.delete(one);
    running++;
    if (one.lane) one.lane.running++;
    one.send();
  }

  function create(
    key: string,
    query: AskedQuery,
    { silent, lane, isReported = true, page }: AskOptions<unknown>,
  ): Request {
    const abort = new AbortController();
    let resolve!: (answer: unknown) => void;
    let reject!: (error: unknown) => void;
    const answer = new Promise<unknown>((...both) => ([resolve, reject] = both));
    let isOver = false;
    function end(): void {
      isOver = true;
      requests.delete(key);
      if (waiting.delete(one)) return;
      running--;
      if (one.lane) one.lane.running--;
    }
    const one: Request = {
      answer,
      users: 0,
      silent,
      lane,
      send() {
        const { signal } = abort;
        serverWait
          .read<unknown>(
            () =>
              page ? page.load({ signal }) : grouped.aggregate(query as AggregateQuery, { signal }),
            signal,
          )
          .then(
            (found) => {
              if (isOver) return;
              hasFailed = false;
              end();
              resolve(found);
              sendNext();
            },
            (error) => {
              if (isOver) return;
              if (isReported) {
                if (!one.silent || !hasFailed) {
                  grouped.reportError(toError(error), one.silent ? "refresh" : "query");
                }
                hasFailed = true;
              }
              end();
              reject(error);
              sendNext();
            },
          );
      },
      cancel() {
        if (isOver) return;
        end();
        abort.abort();
        reject(abort.signal.reason);
        // Those behind it are often cancelled with it.
        queueMicrotask(sendNext);
      },
    };
    requests.set(key, one);
    waiting.add(one);
    return one;
  }

  return {
    shown: shallowRef(),
    refreshes: 0,
    open: createLane(),
    refs: {
      get: (round, fields) => refs.get(refsKey(round, fields)),
      set(round, fields, list) {
        if (refs.size >= MAX_KEPT) refs.clear();
        refs.set(refsKey(round, fields), list);
      },
    },
    async ask<T>(query: AskedQuery, options: AskOptions<T>) {
      const { epoch, signal, silent, lane, page } = options;
      signal.throwIfAborted();
      // The order of `$sort` counts, that of other keys does not.
      const order = Object.keys((query.controls as AggregateQuery["controls"]).$sort ?? {});
      const key = [epoch, page?.size, order, stableValueKey(query)].join(" ");
      const one = requests.get(key) ?? create(key, query, options);
      one.users++;
      one.silent &&= silent;
      // On its way it keeps its place.
      if (!lane && waiting.has(one)) one.lane = undefined;
      sendNext();
      signal.addEventListener(
        "abort",
        () => {
          if (--one.users === 0) one.cancel();
        },
        { once: true },
      );
      return one.answer as Promise<T>;
    },
  };
}
