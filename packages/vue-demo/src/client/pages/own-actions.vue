<script setup lang="ts">
import { ref } from "vue";
import { Client } from "@atscript/db-client";
import {
  AsTable,
  AsTableActions,
  AsTableRoot,
  type ClientFactory,
  type LocalRowAction,
  type RowActionsConfig,
} from "@atscript/vue-table";
import { useMe } from "../api/use-me";
import { createDemoTableComponents, createDemoTableTypes } from "../types/demo-table-types";

// Row actions of the page itself, that the server does not know of: links, a function, and both.
const types = createDemoTableTypes();
const components = createDemoTableComponents();
const said = ref("");

const edit = (row: Record<string, unknown>) => `/customers/${String(row.id)}/edit`;
const extra: LocalRowAction[] = [
  { name: "open", label: "Open", href: edit },
  { name: "ask", label: "Ask and open", href: edit, promptText: "Open $1?" },
  { name: "site", label: "Site", href: (row) => `https://outside.test/${String(row.id)}` },
  { name: "note", label: "Note", onInvoke: (row) => void (said.value = `note ${String(row.id)}`) },
  {
    name: "both",
    label: "Both",
    href: edit,
    onInvoke: (row) => void (said.value = `both ${String(row.id)}`),
  },
];
// As an address in the data of a row may be: it leaves a flag where it runs.
const script = () => "javascript:void(sessionStorage.setItem('hacked','1'))";
const run: LocalRowAction = {
  name: "run",
  label: "Run",
  href: script,
  onInvoke: (row) => void (said.value = `run ${String(row.id)}`),
};
const scripts: LocalRowAction[] = [
  { name: "script", label: "Script", href: script },
  { name: "ask-script", label: "Ask script", href: script, promptText: "Open $1?" },
  run,
  { name: "note", label: "Note", onInvoke: () => {} },
];
const sides: Record<string, RowActionsConfig> = {
  menu: { include: [], extra },
  button: { include: [], extra: extra.slice(0, 1) },
  scripts: { include: [], extra: scripts },
  "script-button": { include: [], extra: [run] },
};
// An app without a router, below a base path: the browser loads what the links show.
const withoutRouter = {
  clientFactory: ((url, options) => new Client(url, options)) satisfies ClientFactory,
  resolveHref: (href: string) => `${href}?from=link`,
  rowActions: {
    include: ["open"],
    extra: [{ name: "own", label: "Own", href: (row) => `/orders/${row.id.toFixed()}/edit` }],
  } satisfies RowActionsConfig<{ id: number }>,
};
const { loaded } = useMe();
</script>

<template>
  <div class="flex-1 overflow-y-auto">
    <div class="p-$l flex flex-col gap-$l">
      <div>
        <div class="as-page-eyebrow">atscript-ui demo</div>
        <h1 class="as-page-title">Own actions</h1>
        <p data-testid="said">{{ said }}</p>
      </div>
      <section
        v-for="(rowActions, side) in loaded ? sides : {}"
        :key="side"
        :data-testid="`actions-${side}`"
        class="flex flex-col gap-$s h-[24em] min-h-0"
      >
        <AsTableRoot
          url="/api/db/tables/customers"
          :types="types"
          :components="components"
          :limit="5"
          :row-actions="rowActions"
          class="flex-1 flex flex-col min-h-0"
        >
          <AsTableActions />
          <AsTable class="flex-1 min-h-0" select="multi" row-actions-column="last" />
        </AsTableRoot>
      </section>
      <section
        v-if="loaded"
        data-testid="actions-browser"
        class="flex flex-col gap-$s h-[24em] min-h-0"
      >
        <AsTableRoot
          v-bind="withoutRouter"
          url="/api/db/tables/orders"
          :types="types"
          :components="components"
          :limit="5"
          class="flex-1 flex flex-col min-h-0"
        >
          <AsTable class="flex-1 min-h-0" row-actions-column="last" />
        </AsTableRoot>
      </section>
    </div>
  </div>
</template>
