/**
 * Whose turn it is to ask the browser for a passkey: a page may have one call at a time, also one
 * that only waits for the autofill. A press comes first and ends any other call. Those that wait
 * for the autofill take turns, the first that came begins, and goes on after the press.
 */

/** Asks the browser. It never rejects. */
type Ask = (signal: AbortSignal) => Promise<void>;

interface Call {
  controller: AbortController;
  ended: Promise<void>;
}

interface Waiting {
  ask: Ask;
  controller?: AbortController;
}

/** A password manager in place of the browser may not know `signal`: then it goes on without it. */
const PATIENCE_MS = 1000;

let running: Call | undefined;
let presses = 0;
const queue = new Set<Waiting>();

/** Calls `ask` at once: Safari wants the call in the click itself. */
function run(controller: AbortController, ask: Ask): Promise<void> {
  const { signal } = controller;
  let end!: () => void;
  const ended = new Promise<void>((resolve) => {
    end = () => {
      if (running === call) running = undefined;
      resolve();
      next();
    };
  });
  const call: Call = { controller, ended };
  running = call;
  signal.addEventListener("abort", () => setTimeout(end, PATIENCE_MS), { once: true });
  ask(signal).then(end, end);
  return ended;
}

function next(): void {
  if (running || presses > 0) return;
  const [first] = queue;
  if (!first) return;
  first.controller = new AbortController();
  void run(first.controller, first.ask);
}

/** Ends the call that goes on, then asks, unless `controller` was aborted meanwhile. */
export async function askInTurn(controller: AbortController, ask: Ask): Promise<void> {
  presses++;
  try {
    while (running) {
      running.controller.abort();
      await running.ended;
    }
    if (!controller.signal.aborted) await run(controller, ask);
  } finally {
    presses--;
    next();
  }
}

/**
 * Asks when it is its turn, and again each time that call has ended, until the returned function
 * is called: that ends the call, too.
 */
export function askInBackground(ask: Ask): () => void {
  const waiting: Waiting = { ask };
  queue.add(waiting);
  next();
  return () => {
    queue.delete(waiting);
    waiting.controller?.abort();
  };
}
