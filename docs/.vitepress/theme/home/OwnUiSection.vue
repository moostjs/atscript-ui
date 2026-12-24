<script setup lang="ts">
import CodePane from "./CodePane.vue";
import { ORDERS } from "./orders";
import OwnReact from "./snippets/own-ui.react.md";
import OwnVue from "./snippets/own-ui.vue.md";
import SectionHead from "./SectionHead.vue";

const open = ORDERS.filter((order) => order.status === "open").toReversed();
/** The bare values of the rows: what a template of one's own gets. */
const TICKETS = [
  { id: 1036, total: "412.00", due: "2026-03-05" },
  { id: 1039, total: "96.50", due: "2026-03-09" },
  { id: 1042, total: "1840.00", due: "2026-03-14" },
];
</script>

<template>
  <section>
    <div class="inner">
      <SectionHead
        title="Your own design, our table logic."
        line="The table still does the loading, filters, sorting and paging. You write the markup, with composables in Vue or hooks in React."
        :more="$framework === 'react' ? '/tables/own-ui-react' : '/tables/own-ui'"
        about="a UI of your own"
      />
      <div class="faces show">
        <div class="ui ui-frame ours" aria-hidden="true">
          <table class="ui-table">
            <thead>
              <tr>
                <th class="num">No.</th>
                <th class="num">Total</th>
                <th>Due</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="order in open" :key="order.id">
                <td class="num">{{ order.id }}</td>
                <td class="num">€{{ order.total }}</td>
                <td>{{ order.due }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <CodePane vue="OrderTickets.vue" react="OrderTickets.tsx">
          <template #vue><OwnVue /></template>
          <template #react><OwnReact /></template>
        </CodePane>
        <div class="tickets" aria-hidden="true">
          <div v-for="ticket in TICKETS" :key="ticket.id">
            <b>{{ ticket.id }}</b>
            <strong>€ {{ ticket.total }}</strong>
            <span>due {{ ticket.due }}</span>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.faces {
  display: grid;
  gap: 28px;
}
.ours {
  align-self: center;
  overflow: hidden;
}
.tickets {
  display: grid;
  align-self: center;
  gap: 14px;
}
/* Somebody else's design: nothing of it is in the default theme. */
.tickets > div {
  display: grid;
  grid-template-columns: 3.4em 1fr;
  align-items: center;
  gap: 0 18px;
  padding: 14px 24px;
  background: #ffd43b;
  color: #1c1400;
  font-family: var(--font-display);
  clip-path: polygon(
    0 0,
    100% 0,
    100% calc(50% - 10px),
    calc(100% - 10px) 50%,
    100% calc(50% + 10px),
    100% 100%,
    0 100%,
    0 calc(50% + 10px),
    10px 50%,
    0 calc(50% - 10px)
  );
}
.tickets b {
  grid-row: 1 / 3;
  align-self: stretch;
  align-content: center;
  border-right: 2px dashed currentColor;
  font-weight: 600;
}
.tickets strong {
  font-size: 30px;
  font-stretch: 75%;
  font-weight: 850;
  line-height: 1.15;
}
.tickets span {
  font-size: 13px;
}
@media (max-width: 639px) {
  .ours {
    display: none;
  }
}
@media (min-width: 640px) and (max-width: 1079px) {
  .faces {
    grid-template-columns: 1fr 1fr;
  }
  .pane {
    grid-row: 1;
    grid-column: 1 / 3;
  }
}
@media (min-width: 1080px) {
  .faces {
    grid-template-columns: minmax(0, 8fr) minmax(0, 12fr) minmax(0, 8fr);
    gap: 40px;
  }
  /* The code takes the place of the table, and makes the tickets. */
  .pane::before,
  .pane::after {
    content: "";
    position: absolute;
    top: 50%;
    right: 100%;
    width: 40px;
    border-top: 2px dashed var(--vp-c-brand-1);
  }
  .pane::after {
    right: auto;
    left: 100%;
    border-top-style: solid;
  }
}
</style>
