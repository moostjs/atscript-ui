<script setup lang="ts">
import { computed, reactive, ref } from "vue";
import CodePane from "./CodePane.vue";
import MockPoints from "./MockPoints.vue";
import { MEASURES, sales, type Choice } from "./sales";
import SectionHead from "./SectionHead.vue";
import AnalyticsReact from "./snippets/analytics.react.md";
import AnalyticsVue from "./snippets/analytics.vue.md";

const WORDS = { good: "Good:", warning: "Warning:", error: "Error:", neutral: "" };

const choice = reactive<Choice>({ measure: "revenue" });
const shownMonth = ref<number>();
const isOpen = reactive<Record<string, boolean>>({ Germany: true });

const page = computed(() => sales(choice));
const label = computed(() => MEASURES.find(({ measure }) => measure === choice.measure)!.label);
/** The month that the head of the chart names, with its amount. */
const month = computed(() => page.value.months[shownMonth.value ?? choice.month ?? -1]);
</script>

<template>
  <section>
    <div class="inner sheet">
      <SectionHead
        class="text"
        title="Dashboards in a few tags."
        more="/tables/totals"
        about="totals, KPI tiles and charts"
      >
        <template #line
          >Key numbers, charts and totals over the same data.<span class="needs-script">
            Click a country, and they all follow.</span
          ></template
        >
      </SectionHead>
      <CodePane vue="Sales.vue" react="Sales.tsx">
        <template #vue><AnalyticsVue /></template>
        <template #react><AnalyticsReact /></template>
      </CodePane>

      <!-- Not hidden from screen readers as the other drawings: this one works. -->
      <div class="ui board" role="group" aria-label="Example: a dashboard of sales">
        <p class="period" role="status">
          <b>{{ page.period }}</b> compared with {{ page.before }}.
        </p>
        <div class="tiles">
          <button
            v-for="tile in page.tiles"
            :key="tile.measure"
            type="button"
            class="card tile"
            :aria-pressed="tile.measure === choice.measure"
            :aria-label="`${tile.label}: ${tile.text}. ${WORDS[tile.status]} ${tile.change} ${tile.from}`"
            @click="choice.measure = tile.measure"
          >
            <span class="name">{{ tile.label }} <span class="ui-muted">{{ tile.ref }}</span></span>
            <span class="amount">{{ tile.text }}</span>
            <span class="change">
              <span class="ui-status" :class="tile.status"
                ><i v-if="WORDS[tile.status]" class="ui-icon"></i>{{ tile.change }}</span
              >
              <span class="ui-muted">{{ tile.from }}</span>
            </span>
            <span class="line" aria-hidden="true">
              <svg viewBox="0 0 100 100" preserveAspectRatio="none">
                <path class="area" :d="`${tile.line}L100 100L0 100Z`" />
                <path class="stroke" :d="tile.line" />
              </svg>
              <i class="dot" :style="{ top: `${tile.end}%` }"></i>
            </span>
          </button>
        </div>

        <div class="charts">
          <div class="card">
            <div class="chart-head">
              <b>{{ label }} by month</b>
              <span v-if="month" aria-hidden="true"
                ><span class="ui-muted">{{ month.name }}:</span> {{ month.text }}</span
              >
            </div>
            <div class="plot">
              <span
                v-for="tick in page.ticks"
                :key="tick.place"
                class="tick"
                aria-hidden="true"
                :style="{ bottom: `${tick.place}%` }"
                ><span>{{ tick.text }}</span></span
              >
              <MockPoints
                v-slot="{ point }"
                v-model:chosen="choice.month"
                v-model:shown="shownMonth"
                class="columns"
                :title="`${label} by month`"
                :points="page.months"
              >
                <i :style="{ height: `${page.months[point.key].share}%` }"></i>
              </MockPoints>
            </div>
            <div class="names ui-muted" aria-hidden="true">
              <span>January 2026</span><span>June 2026</span>
            </div>
          </div>
          <div class="card">
            <div class="chart-head">
              <b>{{ label }} by country</b>
            </div>
            <MockPoints
              v-slot="{ point }"
              v-model:chosen="choice.country"
              class="bars"
              :title="`${label} by country`"
              :points="page.countries"
            >
              <span>{{ point.name }}</span>
              <span class="track"
                ><i
                  :style="{
                    width: `${page.countries.find(({ key }) => key === point.key)!.share}%`,
                  }"
                ></i
              ></span>
              <span class="end">{{ point.text }}</span>
            </MockPoints>
          </div>
        </div>

        <div class="place">
          <div class="card groups">
            <table class="ui-table">
              <thead>
                <tr>
                  <th scope="col">Group</th>
                  <th v-for="{ measure, label: name } in MEASURES" :key="measure" class="num">
                    {{ name }}
                  </th>
                </tr>
              </thead>
              <tbody>
                <template v-for="group in page.groups" :key="group.name">
                  <tr class="top">
                    <th scope="row">
                      <button
                        type="button"
                        :aria-expanded="!!isOpen[group.name]"
                        @click="isOpen[group.name] = !isOpen[group.name]"
                      >
                        <i class="ui-icon down"></i>{{ group.name }}
                      </button>
                    </th>
                    <td v-for="(cell, i) in group.cells" :key="i" class="num">{{ cell }}</td>
                  </tr>
                  <template v-if="isOpen[group.name]">
                    <tr v-for="channel in group.channels" :key="channel.name">
                      <th scope="row" class="channel">{{ channel.name }}</th>
                      <td v-for="(cell, i) in channel.cells" :key="i" class="num">{{ cell }}</td>
                    </tr>
                  </template>
                </template>
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row">Total</th>
                  <td v-for="(cell, i) in page.total" :key="i" class="num">{{ cell }}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.sheet {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 32px;
}
.board {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  align-content: start;
  gap: 12px;
  background: none;
}
.card {
  min-width: 0;
  padding: 14px;
  border: 1px solid var(--ui-line);
  border-radius: calc(var(--ui-radius) * 1.5);
  background: var(--ui-bg);
}
.board :deep(button) {
  margin: 0;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.board :deep(button:focus-visible) {
  z-index: 1;
  outline: 2px solid var(--ui-mark);
  outline-offset: 2px;
  border-radius: var(--ui-radius);
}
.period {
  margin: 0;
  color: var(--ui-muted);
}
.period b {
  color: var(--ui-fg);
  font-weight: 600;
}

/* Tiles */
.tiles {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}
.tile {
  display: flex;
  position: relative;
  flex-direction: column;
  overflow: hidden;
  transition: border-color 0.15s;
}
.board .tile:focus-visible {
  border-radius: calc(var(--ui-radius) * 1.5);
}
.tile[aria-pressed="true"] {
  border-color: var(--ui-mark);
}
.tile[aria-pressed="true"]::after {
  content: "";
  position: absolute;
  inset: auto 0 0;
  height: 3px;
  background: var(--ui-mark);
}
.name {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  font-weight: 500;
  white-space: nowrap;
}
.name > span {
  font-size: 0.89em;
  font-weight: 400;
}
.amount {
  margin: 4px 0 6px;
  font-size: 26px;
  font-weight: 600;
  line-height: 1.15;
  letter-spacing: -0.02em;
}
.change {
  display: flex;
  align-items: center;
  gap: 8px;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.change > .ui-muted {
  font-size: 0.89em;
}
.line {
  display: block;
  position: relative;
  height: 30px;
  margin: 12px 4px 4px 0;
}
.line svg {
  display: block;
  width: 100%;
  height: 100%;
  overflow: visible;
}
.area {
  fill: color-mix(in srgb, var(--ui-mark) 11%, transparent);
}
.stroke {
  fill: none;
  stroke: var(--ui-mark);
  stroke-width: 2px;
  stroke-linejoin: round;
  vector-effect: non-scaling-stroke;
}
.dot {
  position: absolute;
  left: 100%;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--ui-mark);
  box-shadow: 0 0 0 2px var(--ui-bg);
  transform: translate(-50%, -50%);
}

/* Charts */
.charts {
  display: grid;
  gap: 12px;
}
.chart-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 0 12px;
  margin-bottom: 16px;
  font-variant-numeric: tabular-nums;
}
.chart-head b {
  font-weight: 600;
}
.plot {
  position: relative;
  height: 128px;
  margin-left: 42px;
}
.tick {
  position: absolute;
  right: 0;
  left: 0;
  border-top: 1px solid var(--ui-line);
  color: var(--ui-muted);
  font-size: 0.89em;
  line-height: 0;
}
.tick:first-child {
  border-color: var(--ui-muted);
}
.tick span {
  position: absolute;
  right: calc(100% + 8px);
}
.columns {
  display: grid;
  position: absolute;
  inset: 0;
  grid-auto-columns: minmax(0, 1fr);
  grid-auto-flow: column;
}
.charts :deep(button) {
  position: relative;
  padding: 0;
  border: 0;
  background: none;
}
.charts i {
  background: var(--ui-mark);
  transition:
    width 0.25s,
    height 0.25s,
    background-color 0.25s;
}
.columns i {
  position: absolute;
  bottom: 0;
  left: 14%;
  width: 72%;
  border-radius: 4px 4px 0 0;
}
.names {
  display: flex;
  justify-content: space-between;
  margin: 6px 0 0 42px;
  font-size: 0.89em;
}
.bars {
  display: grid;
  grid-template-columns: max-content minmax(0, 1fr) max-content;
}
.bars > :deep(button) {
  display: grid;
  grid-column: 1 / 4;
  grid-template-columns: subgrid;
  align-items: center;
  height: max(var(--ui-height), 2.4em);
  padding: 0 6px;
}
.track {
  align-self: stretch;
  position: relative;
  margin: 0 12px 0 10px;
  border-left: 1px solid var(--ui-muted);
}
.bars i {
  position: absolute;
  top: 19%;
  left: 0;
  height: 62%;
  border-radius: 0 4px 4px 0;
}
.end {
  font-variant-numeric: tabular-nums;
  text-align: right;
}
/* The chosen one keeps its strength and gets a mark at the edge. */
.charts [data-chosen] > :deep([aria-selected="false"] i) {
  background: color-mix(in srgb, var(--ui-mark) 60%, var(--ui-bg));
}
.charts :deep([aria-selected="true"]) {
  background: color-mix(in srgb, var(--ui-mark) 10%, transparent);
  font-weight: 600;
}
.charts :deep([aria-selected="true"])::after {
  content: "";
  position: absolute;
  background: var(--ui-mark);
}
.columns :deep([aria-selected="true"])::after {
  inset: 100% 0 auto;
  height: 3px;
}
.bars :deep([aria-selected="true"])::after {
  inset: 0 auto 0 0;
  width: 3px;
}
@media (hover: hover) {
  .tile:not([aria-pressed="true"]):hover {
    border-color: color-mix(in srgb, var(--ui-mark) 50%, transparent);
  }
  .charts :deep([role="option"]:hover) {
    background: color-mix(in srgb, var(--ui-mark) 10%, transparent);
  }
  .groups button:hover {
    color: var(--ui-link);
  }
}

/* The table */
.groups {
  padding: 0;
  overflow: hidden;
}
.groups :is(th, td) {
  height: 2.45em;
}
.groups :is(tbody, tfoot) th {
  background: none;
  color: inherit;
  font-weight: inherit;
}
.groups tr > :first-child {
  width: 40%;
  border-right: 1px solid var(--ui-line);
}
.groups .top > *,
.groups tfoot :is(th, td) {
  font-weight: 600;
}
.groups tfoot :is(th, td) {
  border-bottom: 0;
  background: var(--ui-head);
}
.groups button {
  display: flex;
  align-items: center;
  gap: 0.6em;
  width: 100%;
  height: 2.45em;
  padding: 0;
  border: 0;
  background: none;
}
.groups button .ui-icon {
  color: var(--ui-muted);
  transition: rotate 0.2s;
}
.groups [aria-expanded="false"] .ui-icon {
  rotate: -90deg;
}
.groups .channel {
  padding-left: 3.4em;
}

@media (min-width: 560px) {
  .charts {
    grid-template-columns: minmax(0, 10fr) minmax(0, 9fr);
  }
}
@media (max-width: 559px) {
  .tiles {
    grid-template-columns: 1fr 1fr;
  }
  .tile:last-child {
    grid-column: 1 / 3;
  }
  .tile:not(:last-child) .change {
    flex-direction: column;
    align-items: start;
    gap: 3px;
  }
  .period {
    font-size: 11.5px;
  }
  .plot {
    height: 112px;
  }
  /* The amounts are the more telling two. */
  .groups tr > :nth-child(3) {
    display: none;
  }
}
@media (max-width: 429px) {
  .place {
    font-size: 12px;
  }
  .groups :is(th, td) {
    padding: 0 0.6em;
  }
  .groups button {
    gap: 0.4em;
  }
  .groups .channel {
    padding-left: 2.6em;
  }
}
/* What to say and to write on the left, what comes of it on the right, all in one view. */
@media (min-width: 1080px) {
  .sheet {
    grid-template-columns: 400px minmax(0, 1fr);
    grid-template-rows: auto 1fr;
    gap: 28px 48px;
  }
  .board {
    grid-row: 1 / 3;
    grid-column: 2;
  }
  /* The height with one open group stays when a click leaves one country: the page does not move. */
  .place {
    min-height: 20.2em;
  }
}
@media (max-width: 1079px) {
  .board {
    order: 1;
  }
  .pane {
    order: 2;
  }
}
@media (prefers-reduced-motion: reduce) {
  .board * {
    transition: none !important;
  }
}
</style>
