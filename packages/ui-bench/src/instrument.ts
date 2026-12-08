import { nextTick, type App } from "vue";

/** Component instance counts, total and per component name. */
export interface InstanceCounts {
  total: number;
  byName: Record<string, number>;
}

const empty = (): InstanceCounts => ({ total: 0, byName: {} });

/** Instances created (`beforeCreate`) and alive (created, not yet unmounted). */
export const counters = { created: empty(), live: empty() };

export function resetCounters(): void {
  counters.created = empty();
  counters.live = empty();
}

const copy = (c: InstanceCounts): InstanceCounts => ({ total: c.total, byName: { ...c.byName } });

export function snapshotCounters(): { created: InstanceCounts; live: InstanceCounts } {
  return { created: copy(counters.created), live: copy(counters.live) };
}

/** `after - before`, dropping names that did not grow. */
export function diffCounters(before: InstanceCounts, after: InstanceCounts): InstanceCounts {
  const byName: Record<string, number> = {};
  for (const [name, n] of Object.entries(after.byName)) {
    const d = n - (before.byName[name] ?? 0);
    if (d > 0) byName[name] = d;
  }
  return { total: after.total - before.total, byName };
}

function bump(c: InstanceCounts, name: string, by: number): void {
  c.total += by;
  c.byName[name] = (c.byName[name] ?? 0) + by;
}

type CountedInstance = { $options: { name?: string; __name?: string } };
const nameOf = (vm: CountedInstance) => vm.$options.name ?? vm.$options.__name ?? "anon";

/**
 * Counts every component instance the app creates — ours and reka-ui's — by
 * name (`name`, else the SFC's `__name`, else `anon`), and the ones alive.
 */
export function installCounter(app: App): void {
  app.mixin({
    beforeCreate(this: CountedInstance) {
      const name = nameOf(this);
      bump(counters.created, name, 1);
      bump(counters.live, name, 1);
    },
    beforeUnmount(this: CountedInstance) {
      bump(counters.live, nameOf(this), -1);
    },
  });
}

export const raf = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

/** One timed step: to the DOM update (`patch`) and to the painted frame (`paint`), in ms. */
export interface StepTiming {
  patch: number;
  paint: number;
}

/**
 * The step timing rule: Vue's DOM update (`nextTick`), then two animation
 * frames, so the updated DOM has been styled, laid out and painted.
 */
export async function paintedAfter(t0: number): Promise<StepTiming> {
  await nextTick();
  const patch = performance.now() - t0;
  await raf();
  await raf();
  return { patch, paint: performance.now() - t0 };
}

const OBSERVE_ALL: MutationObserverInit = {
  childList: true,
  subtree: true,
  attributes: true,
  characterData: true,
};

/**
 * Resolves once `cond()` holds — checked now, then on every DOM mutation under
 * `root` (a MutationObserver callback runs right after Vue's patch, so no
 * frame is waited for). Rejects after 15 s.
 */
export function waitForDom(root: Node, cond: () => boolean): Promise<void> {
  if (cond()) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const observer = new MutationObserver(() => {
      if (!cond()) return;
      observer.disconnect();
      clearTimeout(timer);
      resolve();
    });
    const timer = setTimeout(() => {
      observer.disconnect();
      reject(new Error("waitForDom: timed out"));
    }, 15_000);
    observer.observe(root, OBSERVE_ALL);
  });
}

/**
 * Waits until the DOM under `root` stops changing: three animation frames in a
 * row with no mutation (at most 120 frames). Used between phases, never inside
 * a timed section.
 */
export async function settle(root: Node): Promise<void> {
  let dirty = false;
  const observer = new MutationObserver(() => {
    dirty = true;
  });
  observer.observe(root, OBSERVE_ALL);
  let quiet = 0;
  for (let i = 0; i < 120 && quiet < 3; i++) {
    await raf();
    quiet = dirty ? 0 : quiet + 1;
    dirty = false;
  }
  observer.disconnect();
}

/** Every element in the document (portals included). */
export const domNodeCount = () => document.getElementsByTagName("*").length;
