import { isWithoutAnswer } from "../network";

/** An answer, whose body is read once whoever asks for it. */
export interface WfAnswer {
  res: Response;
  /** Its body; `null` when it has no JSON. Fails when it breaks off. */
  read: () => Promise<unknown>;
  /** Of a request another form sent: its token had been sent before, with no answer. */
  unsure?: boolean;
}

interface Ask {
  /** Whoever leaves aborts it; the request itself is aborted once nobody waits. */
  signal: AbortSignal;
  fetch: typeof globalThis.fetch;
  /** The token was sent before, with no answer: a `410` may not be final. */
  unsure: boolean;
  send: (signal: AbortSignal) => Promise<Response>;
}

export async function askServer(send: Ask["send"], signal: AbortSignal): Promise<WfAnswer> {
  const res = await send(signal);
  let body: Promise<unknown> | undefined;
  const read = () =>
    (body ??= res.json().catch((error: unknown) => {
      if (!signal.aborted && isWithoutAnswer(error)) throw error;
      return null;
    }));
  return { res, read };
}

interface Running {
  answer: Promise<WfAnswer>;
  fetch: typeof globalThis.fetch;
  unsure: boolean;
  join: (signal: AbortSignal) => void;
}

/** The requests the server has not answered, by what they ask. */
const running = new Map<string, Running>();

/**
 * One request for all the forms that ask the same while it runs. The server takes a run out of its
 * store for that time, also when nobody waits any more, so that a second request with the token
 * gets a `410`: a form replaced by another one (another `key`, a `v-if`) goes on with the request
 * of the first. Whoever asks after the answer, or after the last form has left, asks anew.
 *
 * `key` says all that the answer depends on. `isToken`: the run's token is in it; without one the
 * run is the cookie's, which another `fetch` may send to another server.
 */
export async function askServerOnce(key: string, isToken: boolean, ask: Ask): Promise<WfAnswer> {
  const found = running.get(key);
  if (found && (isToken || found.fetch === ask.fetch)) {
    found.join(ask.signal);
    const { res, read } = await found.answer;
    // Data of its own: a form writes into what it shows.
    return { res, unsure: found.unsure, read: async () => structuredClone(await read()) };
  }

  const request = new AbortController();
  let waiting = 0;
  const own: Running = {
    fetch: ask.fetch,
    unsure: ask.unsure,
    answer: askServer(ask.send, request.signal),
    join(signal) {
      waiting++;
      signal.addEventListener("abort", () => {
        waiting--;
        // The form that takes over comes in the same tick.
        queueMicrotask(() => {
          if (waiting > 0) return;
          forget();
          request.abort();
        });
      });
    },
  };
  const forget = () => {
    if (running.get(key) === own) running.delete(key);
  };
  running.set(key, own);
  own.join(ask.signal);
  try {
    return await own.answer;
  } finally {
    forget();
  }
}
