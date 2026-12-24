<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from "vue";
import MockField from "./MockField.vue";
import SectionHead from "./SectionHead.vue";
import OrderModel from "./snippets/order.md";
import { ORDERS } from "./orders";

/** What each part of the model makes. It shows for the chosen part, and describes its radio button. */
const MAKES = {
  Order: "Form: the title. Database: the table.",
  id: "Form: hidden. Table: the first column.",
  customerId: "Form: a picker. Table: customer name.",
  total: "Form and table: amount with currency.",
  status: "Form: a drop-down. Table: a filter.",
  due: "Form: date input. Table: readable date.",
};

const stage = ref<HTMLElement>();
const wires = ref<string[]>([]);
let observer: ResizeObserver | undefined;

const chosen = () => stage.value?.querySelector<HTMLInputElement>("input[name=model]:checked");

/** Lines from the chosen part of the model to what it makes, where the three stand side by side. */
function draw(): void {
  const input = chosen();
  const part = input?.closest(".part");
  const model = stage.value?.querySelector(".model");
  if (!input || !part || !model || !stage.value) return;
  const origin = stage.value.getBoundingClientRect();
  const from = part.getBoundingClientRect();
  const box = model.getBoundingClientRect();
  const y = from.top + from.height / 2 - origin.top;
  const target = (place: string) =>
    stage.value!.querySelector(`.${place} [data-part="${input.value}"]`)?.getBoundingClientRect();
  const field = target("form");
  const column = target("table");
  const lines: string[] = [];
  if (field && field.right < box.left) {
    const x = box.left - origin.left;
    const to = field.top + field.height / 2 - origin.top;
    lines.push(corners([x, y], [x - 24, y], [x - 24, to], [field.right - origin.left + 6, to]));
  }
  if (column && column.left > box.right) {
    const x = box.right - origin.left;
    const top = column.top - origin.top;
    const to = column.left + column.width / 2 - origin.left;
    lines.push(corners([x, y], [x + 24, y], [x + 24, top - 11], [to, top - 11], [to, top - 2]));
  }
  wires.value = lines;
}

type Point = [x: number, y: number];

function corners(...points: Point[]): string {
  const near = ([x, y]: Point, [toX, toY]: Point): Point => {
    const length = Math.hypot(toX - x, toY - y) || 1;
    const step = Math.min(8, length / 2) / length;
    return [x + (toX - x) * step, y + (toY - y) * step];
  };
  const bends = points
    .slice(1, -1)
    .map((point, i) => `L${near(point, points[i]!)}Q${point} ${near(point, points[i + 2]!)}`);
  return `M${points[0]}${bends.join("")}L${points.at(-1)}`;
}

function choose(name: string | undefined): void {
  const input = stage.value?.querySelector<HTMLInputElement>(`input[name=model][value="${name}"]`);
  if (!input || input.checked) return;
  input.checked = true;
  draw();
}

/** Where the mouse was, while it is over the stage. */
let mouse: string | undefined;

/** The mouse chooses by moving. The page moving under it, by a scroll, is no choice. */
function move({ pointerType, screenX, screenY, target }: PointerEvent): void {
  if (pointerType !== "mouse") return;
  const now = `${screenX} ${screenY}`;
  if (mouse && mouse !== now) pick(target);
  mouse = now;
}

/** From both sides: a part of the model, or a field or column. */
function pick(target: EventTarget | null): void {
  const element = target as Element;
  choose(
    element.closest(".part")?.querySelector("input")?.value ??
      element.closest<HTMLElement>("[data-part]")?.dataset.part,
  );
}

onMounted(() => {
  draw();
  observer = new ResizeObserver(draw);
  observer.observe(stage.value!);
  void document.fonts.ready.then(draw);
});
onBeforeUnmount(() => observer?.disconnect());
</script>

<template>
  <section class="slant">
    <div class="inner">
      <SectionHead
        title="A form and a table from one type."
        line="The labels, inputs and columns all come from order.as. Pick a field to see what it becomes in the form and in the table."
        more="/guide/the-as-file"
        about="the .as file"
      />

      <div
        ref="stage"
        class="stage show"
        @pointermove="move"
        @pointerleave="mouse = undefined"
        @click="pick($event.target)"
        @change="draw"
      >
        <fieldset class="model">
          <legend class="visually-hidden">A type, and what each part of it makes</legend>
          <p class="name">order.as</p>
          <div class="night">
            <OrderModel />
            <div class="makes">
              <p v-for="(text, name) in MAKES" :id="`model-${name}`" :key="name" :data-makes="name">
                {{ text }}
              </p>
            </div>
          </div>
        </fieldset>

        <div class="form" aria-hidden="true">
          <p class="name">&lt;AsForm&gt;</p>
          <div class="ui ui-frame">
            <b class="ui-title" data-part="Order">Order</b>
            <MockField
              data-part="customerId"
              label="Customer"
              required
              value="Halvorsen Bikes (1)"
              icon="close"
            />
            <MockField
              data-part="total"
              label="Total"
              required
              number
              prefix="€"
              value="1,840.00"
            />
            <MockField data-part="status" label="Status" required value="open" icon="down" />
            <MockField data-part="due" label="Due" required value="14/03/2026" icon="date" />
            <span class="ui-btn">Submit</span>
          </div>
        </div>

        <div class="table" aria-hidden="true">
          <p class="name">&lt;AsTable&gt;</p>
          <div class="ui ui-frame">
            <table class="ui-table">
              <thead>
                <tr>
                  <th data-part="id" class="num">No.<i class="ui-icon down"></i></th>
                  <th data-part="customerId">Customer<i class="ui-icon down"></i></th>
                  <th data-part="total" class="num">Total<i class="ui-icon down"></i></th>
                  <th data-part="status">Status<i class="ui-icon down"></i></th>
                  <th data-part="due" class="wide">Due<i class="ui-icon down"></i></th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="order in ORDERS" :key="order.id">
                  <td data-part="id" class="num">{{ order.id }}</td>
                  <td data-part="customerId">{{ order.customer }}</td>
                  <td data-part="total" class="num">€{{ order.total }}</td>
                  <td data-part="status">{{ order.status }}</td>
                  <td data-part="due" class="wide">{{ order.due }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <svg class="wires" aria-hidden="true">
          <path v-for="wire in wires" :key="wire" :d="wire" pathLength="1" />
        </svg>
      </div>
    </div>
  </section>
</template>

<style scoped>
/* The model and what it makes */
.stage {
  --lit: var(--vp-c-brand-1);
  --glow: 18%;

  position: relative;
  display: grid;
  gap: 28px;
}
.dark .stage {
  --glow: 26%;
}
.stage > * {
  min-width: 0;
}
.name {
  margin: 0 0 8px;
  color: var(--vp-c-text-2);
  font-family: var(--vp-font-family-mono);
  font-size: 13px;
  line-height: 24px;
}
.model {
  margin: 0;
  padding: 0;
  border: 0;
}
.model .night {
  --lit: var(--vp-c-brand-1);
}
.model :deep([class*="language-"]) {
  border: 1px solid var(--vp-c-divider);
  border-bottom: 0;
  border-radius: 10px 10px 0 0;
  background: var(--vp-c-bg);
  overflow: hidden;
}
.model :deep(pre) {
  padding: 10px 0;
}
.model :deep(pre code) {
  padding: 0;
  line-height: 20px;
}
.model :deep(.part) {
  display: block;
  position: relative;
  padding: 5px 16px 5px 13px;
  border-left: 3px solid transparent;
}
.model :deep(label.part) {
  cursor: pointer;
}
.model :deep(input) {
  position: absolute;
  opacity: 0;
  pointer-events: none;
}
.model :deep(.part:has(:checked)) {
  border-left-color: var(--lit);
  background: color-mix(in srgb, var(--lit) 22%, transparent);
}
.model :deep(.part:has(:focus-visible)) {
  outline: 2px solid var(--lit);
  outline-offset: -2px;
}
.makes {
  padding: 11px 16px 12px;
  border: 1px solid var(--vp-c-divider);
  border-top-color: var(--lit);
  border-radius: 0 0 10px 10px;
  background: var(--vp-c-bg);
}
.makes p {
  display: none;
  margin: 0;
  font-size: 14px;
  font-weight: 600;
  line-height: 1.5;
}
.form .ui {
  display: flex;
  flex-direction: column;
  gap: 15px;
  padding: 18px 20px 20px;
}
.form .ui-title {
  align-self: start;
}
.form .ui-btn {
  align-self: end;
}
.table .ui {
  overflow: hidden;
}
.table :is(th, td) {
  height: 39px;
  padding: 0 9px;
}
.table th > .ui-icon {
  margin-left: 0.3em;
  font-size: 0.8em;
}
[data-part] {
  transition:
    background-color 0.2s,
    box-shadow 0.2s;
}
.form [data-part] {
  border-radius: 3px;
}
.wires {
  display: none;
}

/* The choice lights up both sides, by the state of the radio buttons alone. */
.stage:has([value="Order"]:checked) [data-makes="Order"],
.stage:has([value="id"]:checked) [data-makes="id"],
.stage:has([value="customerId"]:checked) [data-makes="customerId"],
.stage:has([value="total"]:checked) [data-makes="total"],
.stage:has([value="status"]:checked) [data-makes="status"],
.stage:has([value="due"]:checked) [data-makes="due"] {
  display: block;
}
.stage:has([value="Order"]:checked) [data-part="Order"],
.stage:has([value="id"]:checked) [data-part="id"],
.stage:has([value="customerId"]:checked) [data-part="customerId"],
.stage:has([value="total"]:checked) [data-part="total"],
.stage:has([value="status"]:checked) [data-part="status"],
.stage:has([value="due"]:checked) [data-part="due"] {
  background-color: color-mix(in srgb, var(--lit) var(--glow), var(--ui-bg));
}
.stage:has([value="Order"]:checked) .form [data-part="Order"],
.stage:has([value="customerId"]:checked) .form [data-part="customerId"],
.stage:has([value="total"]:checked) .form [data-part="total"],
.stage:has([value="status"]:checked) .form [data-part="status"],
.stage:has([value="due"]:checked) .form [data-part="due"] {
  box-shadow: 0 0 0 6px color-mix(in srgb, var(--lit) var(--glow), var(--ui-bg));
}

@media (max-width: 719px) {
  .table tr:nth-child(n + 6) {
    display: none;
  }
}
@media (max-width: 479px) {
  .table [data-part="id"] {
    display: none;
  }
}
@media (max-width: 539px) {
  .table .wide {
    display: none;
  }
}
@media (min-width: 720px) {
  .stage {
    grid-template-columns: minmax(0, 7fr) minmax(0, 5fr);
  }
  .table {
    grid-column: 1 / -1;
  }
}
@media (min-width: 1240px) {
  .stage {
    grid-template-columns: 248px 344px minmax(0, 1fr);
    gap: 48px;
  }
  /* Room for the line to the table. */
  .name {
    margin-bottom: 22px;
  }
  .form {
    grid-area: 1 / 1;
  }
  .model {
    grid-area: 1 / 2;
  }
  .table {
    grid-area: 1 / 3;
  }
  .wires {
    display: block;
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    overflow: visible;
    pointer-events: none;
  }
}
.wires path {
  fill: none;
  stroke: var(--lit);
  stroke-width: 2;
  stroke-dasharray: 1;
  animation: wire 0.35s ease-out;
}
@keyframes wire {
  from {
    stroke-dashoffset: 1;
  }
}
@media (prefers-reduced-motion: reduce) {
  .wires path {
    animation: none;
  }
  [data-part] {
    transition: none;
  }
}
</style>
