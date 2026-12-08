import type { Component } from "vue";
import type { ReactiveTableState } from "@atscript/vue-table";
import { firstIdOfPage } from "./data";
import { paintedAfter, waitForDom, type StepTiming } from "./instrument";
import EmployeeForm from "./scenarios/EmployeeForm.vue";
import PagedTable from "./scenarios/PagedTable.vue";
import WindowTable from "./scenarios/WindowTable.vue";

export interface StepContext {
  root: HTMLElement;
  /** The table state (`<AsTableRoot>`'s exposed `state`), for table scenarios. */
  state?: ReactiveTableState;
}

export interface Scenario {
  component: Component;
  /** The scenario's first content is in the DOM (checked on every mutation). */
  ready: (root: HTMLElement) => boolean;
  /** Timed steps after mount, by group (e.g. `select`, `arrow`). */
  steps?: (ctx: StepContext) => Promise<Record<string, StepTiming[]>>;
}

const windowRow = (root: HTMLElement, abs: number) =>
  root.querySelector<HTMLElement>(`tr.as-window-data-row[aria-rowindex="${abs + 2}"]`);

function need<T>(value: T | null | undefined, what: string): T {
  if (value === null || value === undefined) throw new Error(`bench: ${what} not found`);
  return value;
}

function check(ok: boolean, what: string): void {
  if (!ok) throw new Error(`bench: check failed — ${what}`);
}

const SCROLL_STEPS = 40;
const SCROLL_ROWS_PER_STEP = 5;

/**
 * Moves the window down through `state.topIndex` — the path the scrollbar
 * drag takes, and what the wheel handler writes once per animation frame.
 */
async function scrollSteps({ root, state }: StepContext) {
  const s = need(state, "table state");
  const out: StepTiming[] = [];
  for (let i = 0; i < SCROLL_STEPS; i++) {
    const next = s.topIndex.value + SCROLL_ROWS_PER_STEP;
    const t0 = performance.now();
    s.topIndex.value = next;
    out.push(await paintedAfter(t0));
  }
  const top = SCROLL_STEPS * SCROLL_ROWS_PER_STEP;
  check(s.topIndex.value === top, `topIndex ${s.topIndex.value} !== ${top}`);
  check(windowRow(root, top) !== null, `row ${top} rendered at the top`);
  return { scroll: out };
}

const SELECT_ROWS = 20;
const ARROW_STEPS = 40;

/**
 * Clicks 20 rows one by one (`select-on="row"`: a click toggles selection and
 * moves the active row), then presses ArrowDown 40 times on the row pool.
 * A row below the window is brought into view first, untimed.
 */
async function selectSteps({ root, state }: StepContext) {
  const s = need(state, "table state");
  const select: StepTiming[] = [];
  for (let abs = 0; abs < SELECT_ROWS; abs++) {
    if (!windowRow(root, abs)) {
      s.topIndex.value = Math.max(0, abs - s.viewportRowCount.value + 1);
      await paintedAfter(performance.now());
    }
    const row = need(windowRow(root, abs), `row ${abs}`);
    // The first data cell (the select cell is the first column).
    const cell = need(row.querySelector("td:nth-child(2)"), `row ${abs} data cell`);
    const t0 = performance.now();
    cell.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, view: window }));
    select.push(await paintedAfter(t0));
  }
  check(s.selectedCount.value === SELECT_ROWS, `selected ${s.selectedCount.value}`);

  const pool = need(root.querySelector<HTMLElement>("tbody.as-window-row-pool"), "row pool");
  pool.focus();
  await paintedAfter(performance.now());
  const startActive = s.activeIndex.value;
  const arrow: StepTiming[] = [];
  for (let i = 0; i < ARROW_STEPS; i++) {
    const t0 = performance.now();
    pool.dispatchEvent(
      new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true, cancelable: true }),
    );
    arrow.push(await paintedAfter(t0));
  }
  const active = startActive + ARROW_STEPS;
  check(s.activeIndex.value === active, `activeIndex ${s.activeIndex.value} !== ${active}`);
  check(windowRow(root, active) !== null, `active row ${active} rendered`);
  return { select, arrow };
}

const PAGE_STEPS = 10;

/** Next page ×10 through `state.pagination` — what a pagination control writes. */
async function pageSteps({ root, state }: StepContext) {
  const s = need(state, "table state");
  const out: StepTiming[] = [];
  for (let i = 0; i < PAGE_STEPS; i++) {
    const page = s.pagination.value.page + 1;
    const want = firstIdOfPage(page);
    const t0 = performance.now();
    s.pagination.value = { ...s.pagination.value, page };
    // The new page lands once its query resolves.
    await waitForDom(root, () => !s.querying.value && s.results.value[0]?.id === want);
    out.push(await paintedAfter(t0));
  }
  check(s.pagination.value.page === PAGE_STEPS + 1, `page ${s.pagination.value.page}`);
  return { page: out };
}

const TYPED = "benchmarkTypingTest1";

/**
 * Types 20 characters into the first text field: per character a `keydown`,
 * the value change with its `input` event (what `v-model` reads) and a `keyup`.
 */
async function typeSteps({ root }: StepContext) {
  const input = need(
    root.querySelector<HTMLInputElement>('input[name="firstName"]'),
    "firstName input",
  );
  input.focus();
  await paintedAfter(performance.now());
  const out: StepTiming[] = [];
  for (const ch of TYPED) {
    const t0 = performance.now();
    input.dispatchEvent(new KeyboardEvent("keydown", { key: ch, bubbles: true }));
    input.value += ch;
    input.dispatchEvent(
      new InputEvent("input", { data: ch, inputType: "insertText", bubbles: true }),
    );
    input.dispatchEvent(new KeyboardEvent("keyup", { key: ch, bubbles: true }));
    out.push(await paintedAfter(t0));
  }
  check(input.value === TYPED, `input value "${input.value}"`);
  return { type: out };
}

const windowTable: Scenario = {
  component: WindowTable,
  ready: (root) => root.querySelectorAll("tr.as-window-data-row").length > 0,
};
const pagedTable: Scenario = {
  component: PagedTable,
  ready: (root) => root.querySelectorAll("tbody tr").length > 0,
};
const employeeForm: Scenario = {
  component: EmployeeForm,
  ready: (root) => root.querySelector("form input") !== null,
};

export const SCENARIOS: Record<string, Scenario> = {
  "window-mount": windowTable,
  "window-scroll": { ...windowTable, steps: scrollSteps },
  "window-select": { ...windowTable, steps: selectSteps },
  "table-mount": pagedTable,
  "table-page": { ...pagedTable, steps: pageSteps },
  "form-mount": employeeForm,
  "form-type": { ...employeeForm, steps: typeSteps },
};
