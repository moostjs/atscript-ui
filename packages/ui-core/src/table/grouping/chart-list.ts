import { computed, shallowRef, type ComputedRef, type Ref, type Unit } from "../../reactivity";
import { startUnits } from "../../units";
import { createAttachment } from "../attachment";
import type { ChartPoint, ChartType } from "./chart";

// How a chart answers to the pointer, the keys and the focus, once for both frameworks.

/** The point that the head of a chart names. */
export interface ChartShown {
  /** The one under the pointer or with the focus, else the chosen one if there is only one. */
  shown: ComputedRef<ChartPoint | null>;
  /** The pointer or the focus is on this point; `null`: on none. */
  show: (point: Pick<ChartPoint, "key"> | null) => void;
}

export function createChartShown(points: () => readonly ChartPoint[]): ChartShown {
  const key = shallowRef<string | null>(null);
  return {
    shown: computed(() => {
      const list = points();
      const pointed = list.find((point) => point.key === key.value);
      if (pointed) return pointed;
      const chosen = list.filter((point) => point.isChosen);
      return chosen.length === 1 ? chosen[0]! : null;
    }),
    show(point) {
      key.value = point?.key ?? null;
    },
  };
}

export interface ChartListOptions {
  /** The element with the points: a `listbox` with an `option` for each, in their order. */
  list: Ref<HTMLElement | null>;
  points: () => readonly ChartPoint[];
  type: () => ChartType;
  /** The currency shown: with another one the Tab key starts anew. */
  currency: () => string | undefined;
  choose: (point: ChartPoint) => void;
  show: ChartShown["show"];
}

/** The handlers are for the list, none for a point. */
export interface ChartList extends Unit {
  /** The key of the one point that the Tab key reaches. */
  tabStop: ComputedRef<string | undefined>;
  onClick: (event: Pick<MouseEvent, "target" | "detail">) => void;
  onKeydown: (event: KeyLike) => void;
  onFocusin: (event: Pick<FocusEvent, "target">) => void;
  onFocusout: (event: Pick<FocusEvent, "target" | "relatedTarget">) => void;
  onPointerdown: (event: PointerLike) => void;
  onPointermove: (event: PointerLike) => void;
  onPointerup: (event: PointerLike) => void;
  onPointercancel: () => void;
  onPointerleave: () => void;
  /** For the slices of a ring, each with the key of its point in `data-key`: they act as the points. */
  onSliceClick: (event: Pick<MouseEvent, "target">) => void;
  onSlicePointermove: (event: Pick<PointerEvent, "target" | "pointerType">) => void;
  onSlicePointerleave: () => void;
}

type KeyLike = Pick<
  KeyboardEvent,
  "key" | "target" | "altKey" | "ctrlKey" | "metaKey" | "shiftKey" | "preventDefault"
>;
type PointerLike = Pick<
  PointerEvent,
  "target" | "pointerId" | "pointerType" | "isPrimary" | "clientX"
>;

const OPTION = "[role=option]";

/**
 * The points of a chart as one stop of the Tab key, with arrow keys inside. On columns, which are
 * narrow, a finger presses, slides to the one it wants and lifts.
 */
export function createChartList(opts: ChartListOptions): ChartList {
  /** The point that had the focus last. */
  const held = shallowRef<{ key: string; index: number; currency: string | undefined }>();
  let pointed: ChartPoint | null = null;
  let focused: ChartPoint | null = null;
  /** The focus came by a key, not by a click or a script: only then the head names its point. */
  let isFocusVisible = false;
  /** The finger that goes over the columns. */
  let finger: number | undefined;
  /** The click after a finger that has chosen. */
  let isClickDone = false;

  /** Side by side over the whole width; else one below the other. */
  const isColumns = () => opts.type() === "columns" || opts.type() === "line";
  const elements = () => [...(opts.list.value?.querySelectorAll<HTMLElement>(OPTION) ?? [])];
  const show = () => opts.show(pointed ?? (isFocusVisible ? focused : null));

  function pointAt(target: EventTarget | null): ChartPoint | null {
    const option = (target as Element | null)?.closest<HTMLElement>(OPTION);
    return (option && opts.points()[elements().indexOf(option)]) || null;
  }

  function sliceAt(target: EventTarget | null): ChartPoint | null {
    const key = (target as Element | null)?.closest("[data-key]")?.getAttribute("data-key");
    return opts.points().find((point) => point.key === key) ?? null;
  }

  /** The column at a place of the window, also beside its bar. */
  function columnAt(x: number): ChartPoint | null {
    const box = opts.list.value?.getBoundingClientRect();
    const points = opts.points();
    if (!box?.width) return null;
    const index = Math.floor(((x - box.left) / box.width) * points.length);
    return points[Math.min(points.length - 1, Math.max(0, index))] ?? null;
  }

  function hold(point: ChartPoint): void {
    const index = opts.points().findIndex(({ key }) => key === point.key);
    held.value = { key: point.key, index, currency: opts.currency() };
  }

  const tabIndex = computed(() => {
    const points = opts.points();
    const last = held.value;
    if (last && last.currency === opts.currency()) {
      const at = points.findIndex(({ key }) => key === last.key);
      return at < 0 ? Math.min(last.index, points.length - 1) : at;
    }
    return Math.max(
      0,
      points.findIndex((point) => point.isChosen),
    );
  });

  /** New points come in place of the old ones: the focus stays, and does not fall to the page. */
  function keepFocus(list: HTMLElement): () => void {
    if (typeof MutationObserver === "undefined") return () => {};
    const observer = new MutationObserver(() => {
      if (!focused || list.contains(document.activeElement)) return;
      if (document.activeElement && document.activeElement !== document.body) return;
      elements()[tabIndex.value]?.focus({ preventScroll: true });
    });
    observer.observe(list, { childList: true });
    return () => {
      observer.disconnect();
      pointed = focused = null;
      finger = undefined;
      opts.show(null);
    };
  }

  function pick(point: ChartPoint): void {
    hold(point);
    if (point.canChoose) opts.choose(point);
  }

  function endOfFinger(): void {
    finger = undefined;
    pointed = null;
    show();
  }

  return {
    tabStop: computed(() => opts.points()[tabIndex.value]?.key),
    onClick({ target, detail }) {
      const isDone = isClickDone && detail > 0;
      isClickDone = false;
      const point = pointAt(target);
      if (!isDone && point) pick(point);
    },
    onKeydown(event) {
      isClickDone = false;
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const all = elements();
      const at = all.indexOf((event.target as Element).closest<HTMLElement>(OPTION)!);
      if (at < 0) return;
      const [back, on] = isColumns() ? ["ArrowLeft", "ArrowRight"] : ["ArrowUp", "ArrowDown"];
      const to = { [back!]: at - 1, [on!]: at + 1, Home: 0, End: all.length - 1 }[event.key];
      if (to === undefined) return;
      event.preventDefault();
      // Safari shows no focus after a key whose default is prevented, unless it is told to.
      all[Math.min(all.length - 1, Math.max(0, to))]!.focus({ focusVisible: true } as FocusOptions);
      isFocusVisible = true;
      show();
    },
    onFocusin({ target }) {
      const point = pointAt(target);
      if (!point) return;
      // The finger pressed this one, and has chosen another.
      if (!isClickDone) hold(point);
      focused = point;
      isFocusVisible = (target as Element).matches(":focus-visible");
      show();
    },
    onFocusout({ target, relatedTarget }) {
      const last = focused;
      const leave = () => {
        if (focused !== last) return;
        focused = null;
        show();
      };
      if (relatedTarget) return leave();
      // A point taken out may say so too: then the focus is to stay (`keepFocus`).
      queueMicrotask(() => {
        if ((target as Element).isConnected) leave();
      });
    },
    onPointerdown({ pointerType, isPrimary, pointerId, clientX }) {
      isClickDone = false;
      if (pointerType !== "touch" || !isPrimary || !isColumns()) return;
      finger = pointerId;
      pointed = columnAt(clientX);
      show();
    },
    onPointermove({ pointerType, pointerId, clientX, target }) {
      if (pointerType === "touch") {
        if (pointerId !== finger) return;
        pointed = columnAt(clientX);
      } else pointed = pointAt(target);
      show();
    },
    onPointerup({ pointerId, clientX }) {
      if (finger === undefined || pointerId !== finger) return;
      const point = columnAt(clientX);
      isClickDone = true;
      endOfFinger();
      if (point) pick(point);
    },
    onPointercancel: endOfFinger,
    onPointerleave() {
      // A finger stays with its column until it lifts.
      if (finger === undefined) endOfFinger();
    },
    onSliceClick({ target }) {
      const point = sliceAt(target);
      if (point) pick(point);
    },
    onSlicePointermove({ target, pointerType }) {
      if (pointerType === "touch") return;
      pointed = sliceAt(target);
      show();
    },
    onSlicePointerleave: endOfFinger,
    start: () => startUnits([createAttachment(opts.list, keepFocus)]),
  };
}

// ── The names below the columns ──────────────────────────────

export interface ChartName {
  key: string;
  text: string;
  /** 1 is always shown, 2 and 3 from a certain width of the chart on. */
  rank: 1 | 2 | 3;
  /** The first and the last one begin and end with the chart. */
  edge: "start" | "end" | undefined;
  /** The middle of its column, in percent. */
  at: number;
}

/** Longer names need more room. */
const LONG_NAME = 14;

/** Which names can stand below the columns, in the order of time. */
export function chartNames(points: readonly Pick<ChartPoint, "key" | "text">[]): {
  names: ChartName[];
  isLong: boolean;
} {
  if (points.length === 0) return { names: [], isLong: false };
  const last = points.length - 1;
  const ranks = new Map<number, ChartName["rank"]>();
  const add = (index: number, rank: ChartName["rank"]) => {
    if (!ranks.has(index)) ranks.set(index, rank);
  };
  add(0, 1);
  add(last, 1);
  add(Math.round(last / 2), 2);
  if (points.length <= 6) for (const index of points.keys()) add(index, 3);
  else if (points.length >= 9) for (const part of [0.25, 0.75]) add(Math.round(last * part), 3);
  const names = [...ranks]
    .toSorted(([a], [b]) => a - b)
    .map(([index, rank]): ChartName => {
      const { key, text } = points[index]!;
      return {
        key,
        text,
        rank,
        edge: index === 0 ? "start" : index === last ? "end" : undefined,
        at: ((index + 0.5) / points.length) * 100,
      };
    });
  return { names, isLong: names.some(({ text }) => text.length > LONG_NAME) };
}
