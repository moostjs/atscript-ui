import { setDefaultClientFactory } from "@atscript/ui";
import { installDynamicResolver } from "@atscript/ui-fns";
import type { ReactiveTableState } from "@atscript/vue-table";
import { createApp, type App } from "vue";
import { benchClientFactory } from "./data";
import {
  counters,
  diffCounters,
  domNodeCount,
  installCounter,
  raf,
  resetCounters,
  settle,
  snapshotCounters,
  waitForDom,
  type InstanceCounts,
  type StepTiming,
} from "./instrument";
import { SCENARIOS } from "./scenarios";
import "@unocss/reset/tailwind.css";
import "virtual:uno.css";
import "./styles/app.css";

// The demo's client entry wiring: the `@ui.form.fn.*` resolver, then the
// app-wide client factory every `<AsTableRoot :url>` asks for its client.
installDynamicResolver();
setDefaultClientFactory(benchClientFactory);

interface MountResult {
  /** Mount call → the scenario's first content in the DOM, ms. */
  dom: number;
  /** Mount call → that DOM painted (two animation frames later), ms. */
  paint: number;
  /** Instances alive after mount (once the DOM settled). */
  instances: InstanceCounts;
  /** Instances created by the mount (some may be gone again). */
  created: InstanceCounts;
  domNodes: number;
  /** Data rows in the DOM after mount (table scenarios). */
  rows: number;
}

interface RunResult {
  steps: Record<string, StepTiming[]>;
  /** Instances created during the steps. */
  created: InstanceCounts;
  /** Instances alive after the steps. */
  live: InstanceCounts;
  domNodes: number;
}

const params = new URLSearchParams(location.search);
const name = params.get("s") ?? "";
const scenario = SCENARIOS[name];
const host = document.getElementById("app")!;

let app: App | null = null;
let tableState: ReactiveTableState | undefined;

async function mount(): Promise<MountResult> {
  if (!scenario) throw new Error(`bench: unknown scenario "${name}"`);
  if (app) throw new Error("bench: already mounted");
  resetCounters();
  const t0 = performance.now();
  app = createApp(scenario.component, {
    onReady: (state: ReactiveTableState) => {
      tableState = state;
    },
  });
  installCounter(app);
  app.mount(host);
  await waitForDom(host, () => scenario.ready(host));
  const dom = performance.now() - t0;
  await raf();
  await raf();
  const paint = performance.now() - t0;
  await settle(host);
  const counts = snapshotCounters();
  return {
    dom,
    paint,
    instances: counts.live,
    created: counts.created,
    domNodes: domNodeCount(),
    rows: host.querySelectorAll("tbody tr").length,
  };
}

async function run(): Promise<RunResult | null> {
  if (!scenario?.steps) return null;
  if (!app) throw new Error("bench: mount first");
  const before = snapshotCounters();
  const steps = await scenario.steps({ root: host, state: tableState });
  await settle(host);
  const after = snapshotCounters();
  return {
    steps,
    created: diffCounters(before.created, after.created),
    live: after.live,
    domNodes: domNodeCount(),
  };
}

function unmount(): void {
  app?.unmount();
  app = null;
  tableState = undefined;
}

/**
 * Runs `fn` from a page task of its own (a timer), not from the caller's: a
 * call the runner makes through CDP evaluation is not counted in Chrome's
 * `ScriptDuration`, a timer task and its microtasks are.
 */
function inTask<T>(fn: () => Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    setTimeout(() => {
      fn().then(resolve, reject);
    }, 0);
  });
}

const bench = {
  /** Every scenario name, in run order (the runner's default list). */
  scenarios: Object.keys(SCENARIOS),
  counters,
  hasSteps: !!scenario?.steps,
  mount: () => inTask(mount),
  run: () => inTask(run),
  unmount,
};

declare global {
  interface Window {
    __bench?: typeof bench;
  }
}

window.__bench = bench;

if (!scenario) {
  // Manual use (`bench:app`): a list of scenario links.
  host.innerHTML = `<ul style="padding:24px">${bench.scenarios
    .map((s) => `<li><a href="?s=${s}">${s}</a></li>`)
    .join("")}</ul>`;
} else if (!navigator.webdriver) {
  // Manual use: mount, run the steps, and log the records the runner reads
  // (here unthrottled, and without the runner's cross-origin isolation).
  void (async () => {
    console.log("[bench] mount", await mount());
    console.log("[bench] run", await run());
  })();
}
