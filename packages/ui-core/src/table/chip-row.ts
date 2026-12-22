import { computed, ref, type ComputedRef, type Ref, type Unit } from "../reactivity";
import { createWatcher, startUnits } from "../units";
import { createAttachment, observeSize } from "./attachment";

export interface ChipRowOptions {
  texts: () => readonly string[];
  /** The one-line row the chips show in. */
  row: Ref<HTMLElement | null>;
  /** A hidden copy: every chip of `measured`, then "+N more". */
  measure: Ref<HTMLElement | null>;
}

/** Chips in one line: as many as fit, then "+N more". */
export interface ChipRow extends Unit {
  /** The chips to render for measuring. */
  measured: ComputedRef<readonly string[]>;
  /** The chips that fit. */
  visible: ComputedRef<readonly string[]>;
  /** How many do not. */
  hiddenCount: ComputedRef<number>;
}

/** More chips never fit: a bulk action on 1000 rows renders no 1000 hidden chips. */
const MEASURE_CAP = 50;

export function createChipRow(opts: ChipRowOptions): ChipRow {
  const measured = computed(() => {
    const texts = opts.texts();
    return texts.length > MEASURE_CAP ? texts.slice(0, MEASURE_CAP) : texts;
  });
  const fits = ref(0);

  function fit() {
    const count = measured.value.length;
    if (count <= 1) {
      fits.value = count;
      return;
    }
    const row = opts.row.value;
    const measure = opts.measure.value;
    if (row && measure) fits.value = countFitting(row.clientWidth, measure);
  }

  const units: Unit[] = [
    createAttachment(opts.row, (node) => observeSize(node, fit)),
    createWatcher(measured, fit, { flush: "post" }),
  ];
  return {
    measured,
    visible: computed(() => measured.value.slice(0, fits.value)),
    hiddenCount: computed(() => opts.texts().length - fits.value),
    start() {
      fit();
      return startUnits(units);
    },
  };
}

function countFitting(available: number, measure: HTMLElement): number {
  const widths = Array.from(measure.children, (el) => (el as HTMLElement).offsetWidth);
  const more = widths.pop() ?? 0;
  const { columnGap, gap: anyGap } = window.getComputedStyle(measure);
  const gap = Number.parseFloat(columnGap || anyGap || "0") || 0;
  let used = 0;
  for (let i = 0; i < widths.length; i++) {
    used += widths[i]! + (i === 0 ? 0 : gap);
    const reserve = i === widths.length - 1 ? 0 : gap + more;
    if (used + reserve > available) return i;
  }
  return widths.length;
}
