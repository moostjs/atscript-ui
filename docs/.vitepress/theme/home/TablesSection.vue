<script setup lang="ts">
import CodePane from "./CodePane.vue";
import { ORDERS } from "./orders";
import SectionHead from "./SectionHead.vue";
import TableReact from "./snippets/table.react.md";
import TableVue from "./snippets/table.vue.md";

/** The parts of the drawing with a number. */
const PARTS = [
  "Saved views",
  "Filters by field type",
  "Your own actions",
  "Select all matching rows",
  "Sort and hide columns",
  "A link to this view",
];
const open = ORDERS.filter((order) => order.status !== "shipped").slice(0, 6);
</script>

<template>
  <section class="slant">
    <div class="inner">
      <div class="split">
        <SectionHead
          title="Give it a URL, get a table."
          line="Point the component at a REST endpoint from Atscript&nbsp;DB. It loads the columns and rows, with filters, sorting, saved views and bulk actions."
          more="/tables/"
          about="tables"
        />
        <CodePane vue="Orders.vue" react="Orders.tsx">
          <template #vue><TableVue /></template>
          <template #react><TableReact /></template>
        </CodePane>
      </div>

      <div class="show">
        <div class="ui ui-frame" aria-hidden="true">
          <div class="address" data-no="6">
            <span>/orders?status=open^status=paid&amp;$sort=-due&amp;$snapshot</span>
          </div>
          <div class="toolbar">
            <span class="ui-btn quiet" data-no="1"
              >To be delivered&nbsp;<i class="ui-icon down"></i
            ></span>
            <span class="ui-filter" data-no="2">
              <b>Status</b>
              <span
                ><i class="ui-tag">open <i class="ui-icon close"></i></i>&nbsp;<i class="ui-tag"
                  >paid <i class="ui-icon close"></i></i
              ></span>
              <span class="fit"><i class="ui-icon help"></i></span>
            </span>
            <span class="ui-filter optional">
              <b>Due</b><span class="ui-muted">YYYY-MM-DD</span>
              <span class="fit"><i class="ui-icon help"></i></span>
            </span>
            <span class="ui-btn" data-no="3">Mark as shipped</span>
          </div>
          <div class="banner" data-no="4">
            <span>All 100 rows loaded are selected.</span
            ><b class="ui-link">Select all 1,243 matching</b>
          </div>
          <div class="rows">
            <table class="ui-table">
              <thead>
                <tr>
                  <th class="tick">
                    <i class="ui-box on"><i class="ui-icon check"></i></i>
                  </th>
                  <th class="num narrow">No.<i class="ui-icon down"></i></th>
                  <th>Customer<i class="ui-icon down"></i></th>
                  <th class="num">Total<i class="ui-icon down"></i></th>
                  <th class="menu-of" data-no="5">
                    Status<i class="ui-icon down"></i>
                    <div class="ui-menu">
                      <span>Ascending</span><span>Descending</span><span>Filter…</span
                      ><span>Hide column</span>
                    </div>
                  </th>
                  <th class="narrow">Due<i class="ui-icon down"></i></th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="order in open" :key="order.id" class="on">
                  <td class="tick">
                    <i class="ui-box on"><i class="ui-icon check"></i></i>
                  </td>
                  <td class="num narrow">{{ order.id }}</td>
                  <td>{{ order.customer }}</td>
                  <td class="num">€{{ order.total }}</td>
                  <td>{{ order.status }}</td>
                  <td class="narrow">{{ order.due }}</td>
                  <td class="tick"><i class="ui-icon menu"></i></td>
                </tr>
              </tbody>
            </table>
            <span class="scrollbar"></span>
          </div>
        </div>
        <ol>
          <li v-for="title in PARTS" :key="title">{{ title }}</li>
        </ol>
      </div>
    </div>
  </section>
</template>

<style scoped>
.address {
  padding: 0 16px;
  border-bottom: 1px solid var(--ui-line);
  color: var(--ui-muted);
  font-family: var(--vp-font-family-mono);
  font-size: 12px;
  line-height: 38px;
}
.address span {
  display: block;
  margin-right: 28px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 12px 18px;
  padding: 16px;
}
.fit {
  flex: none !important;
}
.toolbar > .ui-btn:last-child {
  margin-left: auto;
}
.banner {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 2px 12px;
  padding: 7px 16px;
  border-block: 1px solid var(--ui-line);
  background: var(--ui-head);
}
.rows {
  position: relative;
  padding-right: 14px;
}
.scrollbar {
  position: absolute;
  top: 44px;
  right: 4px;
  width: 6px;
  height: 34px;
  border-radius: 3px;
  background: var(--ui-line);
}
.tick {
  width: 3.5em;
}
.menu-of {
  position: relative;
  overflow: visible;
}
.menu-of .ui-menu {
  position: absolute;
  z-index: 1;
  top: calc(100% - 4px);
  left: 6px;
  min-width: 11em;
  padding: 4px 0;
  color: var(--ui-fg);
  font-weight: 400;
}
/* The numbers of the list below, on the parts they explain. */
[data-no] {
  position: relative;
  overflow: visible;
}
[data-no]::after,
li::before {
  display: grid;
  place-items: center;
  width: 22px;
  height: 22px;
  border-radius: 50%;
  background: var(--vp-c-brand-1);
  color: var(--vp-c-bg);
  font-family: var(--vp-font-family-base);
  font-size: 12px;
  font-weight: 700;
  line-height: 1;
}
[data-no]::after {
  content: attr(data-no);
  position: absolute;
  z-index: 2;
  top: -9px;
  left: -9px;
}
.address::after {
  top: 8px;
  left: auto;
  right: 12px;
}
.banner::after {
  top: 6px;
  left: 12px;
}
.menu-of::after {
  top: -8px;
  left: 0;
}
ol {
  counter-reset: part;
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 12px 24px;
  margin: 24px 0 0;
  padding: 0;
  list-style: none;
}
li {
  display: flex;
  align-items: center;
  gap: 9px;
  margin: 0;
  counter-increment: part;
  font-size: 14.5px;
  font-weight: 600;
}
li::before {
  content: counter(part);
  flex: none;
}
@media (max-width: 1159px) {
  ol {
    display: grid;
    grid-template-columns: repeat(3, auto);
  }
}
@media (max-width: 767px) {
  .narrow,
  .optional {
    display: none;
  }
  .toolbar > .ui-btn:last-child {
    margin-left: 0;
  }
}
@media (max-width: 519px) {
  ol {
    grid-template-columns: 1fr 1fr;
    gap: 12px 14px;
  }
  li {
    font-size: 13px;
    line-height: 1.35;
  }
  .menu-of .ui-menu {
    right: 0;
    left: auto;
  }
  tr > :last-child {
    display: none;
  }
  .ui-table :is(th, td) {
    padding: 0 6px;
  }
  .tick {
    width: 2.4em;
  }
}
</style>
