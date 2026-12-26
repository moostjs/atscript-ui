import { stableValueKey } from "@atscript/ui";
import type { TotalsGroup } from "@atscript/ui-table";
import type { AggregateQuery } from "@uniqu/core";
import { shallowRef, type ShallowRef } from "../../reactivity";
import type { ReactiveTableState } from "../types";
import type { Round } from "./rounds";

type Row = Record<string, unknown>;

export interface AskOptions {
  /** A request under way answers only one of the same epoch: after a refresh it is too old. */
  epoch: string;
  /** Cancels the request once nobody waits for it any more. */
  signal: AbortSignal;
  /** Nothing on the page shows it, so of several failures one after the other only the first is told. */
  silent: boolean;
  /** It is for the groups in a group: those at the top and the totals over all rows go first. */
  isInner: boolean;
  /** `false`: whoever asks tells of a failure. Only for an `epoch` of its own. */
  isReported?: boolean;
}

/** Open groups have a request each; the rows, and the rest of the page, need room as well. */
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
  ask: (query: AggregateQuery, options: AskOptions) => Promise<readonly Row[]>;
  /** The currencies or units of the rows of a round, by the fields that hold them. */
  refs: {
    get: (round: Pick<Round, "signature">, fields: readonly string[]) => Row[] | undefined;
    set: (round: Pick<Round, "signature">, fields: readonly string[], list: Row[]) => void;
  };
}

interface Request {
  answer: Promise<readonly Row[]>;
  users: number;
  silent: boolean;
  isInner: boolean;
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

function createRequestShare({ grouped }: ReactiveTableState): RequestShare {
  /** Those that have no answer yet. */
  const requests = new Map<string, Request>();
  /** Those of them that are not sent yet, in their order. */
  const waiting = new Set<Request>();
  let running = 0;
  let hasFailed = false;
  const refs = new Map<string, Row[]>();
  const refsKey = ({ signature }: Pick<Round, "signature">, fields: readonly string[]) =>
    JSON.stringify([signature, fields]);

  function sendNext(): void {
    while (running < MAX_AT_ONCE && waiting.size > 0) {
      const all = [...waiting];
      const next = all.find((one) => !one.isInner) ?? all[0]!;
      waiting.delete(next);
      running++;
      next.send();
    }
  }

  function create(
    key: string,
    query: AggregateQuery,
    { silent, isInner, isReported = true }: AskOptions,
  ): Request {
    const abort = new AbortController();
    let resolve!: (rows: readonly Row[]) => void;
    let reject!: (error: unknown) => void;
    const answer = new Promise<readonly Row[]>((...both) => ([resolve, reject] = both));
    let isOver = false;
    function end(): void {
      isOver = true;
      requests.delete(key);
      if (!waiting.delete(one)) running--;
    }
    const one: Request = {
      answer,
      users: 0,
      silent,
      isInner,
      send() {
        grouped.aggregate(query, { signal: abort.signal }).then(
          (rows) => {
            if (isOver) return;
            hasFailed = false;
            end();
            resolve(rows);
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
    refs: {
      get: (round, fields) => refs.get(refsKey(round, fields)),
      set(round, fields, list) {
        if (refs.size >= MAX_KEPT) refs.clear();
        refs.set(refsKey(round, fields), list);
      },
    },
    async ask(query, options) {
      const { epoch, signal, silent, isInner } = options;
      signal.throwIfAborted();
      // The order of `$sort` counts, that of other keys does not.
      const order = Object.keys(query.controls.$sort ?? {});
      const key = [epoch, order, stableValueKey(query)].join(" ");
      const one = requests.get(key) ?? create(key, query, options);
      one.users++;
      one.silent &&= silent;
      one.isInner &&= isInner;
      sendNext();
      signal.addEventListener(
        "abort",
        () => {
          if (--one.users === 0) one.cancel();
        },
        { once: true },
      );
      return one.answer;
    },
  };
}
