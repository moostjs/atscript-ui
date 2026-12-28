<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import {
  AsTable,
  AsTableRoot,
  AsWindowTable,
  browserPresets,
  useTableUrlQuery,
  type ActionResult,
  type AsPresetConfig,
  type ColumnMenuConfig,
  type SelectOn,
  type TVueTableActionInfo,
} from "@atscript/vue-table";
import ViewsPlace from "./ViewsPlace.vue";
import TableToolbar from "./TableToolbar.vue";
import TablePagination from "./TablePagination.vue";
import InfiniteScroll from "./InfiniteScroll.vue";
import { getDemoTable, type ActionsColumn, type TableKind, type TableMode } from "../domain/tables";
import { areViewsMoved } from "../domain/views-place";
import { useMe } from "../api/use-me";
import { onActionToast } from "../api/error-bus";
import { clientForTable } from "../api/client-factory";
import { createDemoTableTypes, createDemoTableComponents } from "../types/demo-table-types";

// No `:controls` map — every chrome slot falls back to its built-in
// internally, and the dialogs stay lazy (bundled + mounted on first open).
const types = createDemoTableTypes();
const components = createDemoTableComponents();

const props = defineProps<{ path: string; label: string }>();
const tableMeta = computed(() => getDemoTable(props.path));

// Shareable URLs: filters, sorters, pagination, and search are reflected in
// the browser query string (e.g. `?status=active&$sort=-createdAt&$skip=50`).
// Pasting a URL in another tab opens the same view in one fetch. Per-aspect
// gating (`urlQuerySync` below) lets each table opt out of any of the four —
// e.g. orders sets `{ pagination: false }` so a shared URL restores filters
// but lands recipients on page 1 instead of pinning them to the linker's page.
const route = useRoute();
const router = useRouter();
// A table with a host-owned scope (`hostScope`) fences that route key off from
// the table's URL bridge: a column filter of the same name never reads or
// writes it.
const urlQuery = useTableUrlQuery(route, router, {
  preserveKeys: (key) => key === tableMeta.value?.hostScope?.key,
});

// `<AsTableRoot :key="path">` remounts per table, so reading `tableMeta` at
// call time picks the current table's key field (`taskId` on the board view).
const rowValueFn = (row: Record<string, unknown>) => row[tableMeta.value?.rowKey ?? "id"];
const kind = computed<TableKind>(() => tableMeta.value?.kind ?? "virtual");
const mode = computed<TableMode>(() => tableMeta.value?.mode ?? "pagination");
const limit = computed(() => tableMeta.value?.limit);
const actionsColumn = computed<ActionsColumn>(() => tableMeta.value?.actionsColumn ?? "last");
const urlQuerySync = computed(() => tableMeta.value?.urlQuerySync);
const apiPath = computed(() => tableMeta.value?.apiPath ?? props.path);
// Host-owned scope: the page's own route key (`?status=shipped`) is the
// table's forced filter. A getter-backed prop, so a switch re-queries the
// mounted table on page 1 — no `:key`, no remount.
const hostScope = computed(() => tableMeta.value?.hostScope);
const scopeValue = computed(() => {
  const key = hostScope.value?.key;
  const v = key ? route.query[key] : undefined;
  return typeof v === "string" && v ? v : undefined;
});
function setScope(value: string | undefined) {
  const key = hostScope.value?.key;
  if (!key) return;
  const query = { ...route.query };
  if (value) query[key] = value;
  else delete query[key];
  void router.replace({ query });
}
// "Hold queries": `:block-query` — a switch while held sends nothing, and
// releasing it sends one query with the latest scope.
const holdQueries = ref(false);
const forceFilters = computed(() =>
  hostScope.value
    ? scopeValue.value
      ? { [hostScope.value.key]: scopeValue.value }
      : undefined
    : tableMeta.value?.forceFilters,
);
const areMoved = ref(areViewsMoved());
const preset = computed<AsPresetConfig>(() => {
  const { systemPresets, presetsInBrowser, tableKey = props.path } = tableMeta.value ?? {};
  const own = { tableKey, systemPresets };
  return presetsInBrowser && !areMoved.value
    ? { ...own, store: browserPresets({ user: () => me.value?.username }) }
    : { ...own, url: "/api/db/_presets" };
});
const DEFAULT_COLUMN_MENU: ColumnMenuConfig = {
  sort: true,
  filters: true,
  hide: true,
  resetWidth: true,
};
const columnMenu = computed<ColumnMenuConfig>(
  () => tableMeta.value?.columnMenu ?? DEFAULT_COLUMN_MENU,
);

const { me, loaded: meLoaded } = useMe();
const canWrite = computed(() => !!me.value?.permissions?.[props.path]?.write);
// Per-table delete opt-out: customers shows "View orders" as the only row
// action and we don't want Delete to compete (the single-action collapse
// only fires when the row has exactly one action). Other tables fall back
// to write-permission gating.
const canDeleteRows = computed(() => canWrite.value && !tableMeta.value?.noRowDelete);

// Selection-mode toggle. Default to multi when the user can write so bulk
// actions are reachable; the toolbar exposes a flip button so testers can
// verify both `select="multi"` and `select="none"` paths — particularly the
// `merge-select` placement which only renders the actions column in `none`.
// `selectMode` is reactive end-to-end: the renderer re-evaluates the column
// structure live (no remount) and `selectedRows` is auto-cleared on the
// `multi → none` transition. Default `none` so each table opens in its
// passive state — row click/dblclick fires the default action and per-row
// actions render inline; the toolbar's flip button opts into `multi` for
// the checkbox column + bulk-action paths.
const selectMode = ref<"none" | "multi">("none");
// Selection showcases (`selection` in `DEMO_TABLES`) always render `multi`.
const selection = computed(() => tableMeta.value?.selection);
const select = computed<"none" | "multi">(() =>
  selection.value ? "multi" : canWrite.value ? selectMode.value : "none",
);
// Live `select-on` + custom-control switches for the selection showcase strip.
const selectOn = ref<SelectOn>("row");
const customSelectControls = ref(false);
function toggleSelectMode() {
  selectMode.value = selectMode.value === "multi" ? "none" : "multi";
}
watch(
  () => props.path,
  () => {
    selectMode.value = "none";
    selectOn.value = selection.value?.on ?? "row";
    customSelectControls.value = false;
    holdQueries.value = false;
  },
  { immediate: true },
);

let toastSeq = 0;
function pushToast(ok: boolean, message: string) {
  onActionToast.emit({ id: `t-${++toastSeq}`, ok, message });
}

/**
 * RFC 4180-ish CSV serialiser. Quotes any field containing a comma, quote or
 * newline; doubles embedded quotes. Headers come from the first row's keys.
 */
function rowsToCsv(rows: Record<string, unknown>[]): string {
  if (rows.length === 0) return "";
  const headers = Object.keys(rows[0]!);
  const escape = (v: unknown): string => {
    if (v === null || v === undefined) return "";
    const s = typeof v === "object" ? JSON.stringify(v) : String(v);
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines: string[] = [headers.join(",")];
  for (const row of rows) {
    lines.push(headers.map((h) => escape(row[h])).join(","));
  }
  return lines.join("\n");
}

async function downloadCsv(apiName: string, ids: unknown[]) {
  const client = clientForTable(apiName);
  // ids empty (table-level) → first 5000 rows. ids non-empty (rows-level) →
  // filter by PK. Single-PK tables only — composite-PK demo tables aren't on
  // the CSV path today.
  const filter = ids.length > 0 ? { id: { $in: ids } } : {};
  const controls = { $limit: 5000 };
  const rows = (await client.query({ filter, controls })) as Record<string, unknown>[];
  const csv = rowsToCsv(rows);
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${name}-${Date.now()}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

// `ids` is `Record<string, unknown>[]` per db-client preferredId model — bare
// `Array#join` would emit `[object Object]`. Field order isn't load-bearing
// here (toast text only), so a `/`-joined values list is good enough.
function formatIds(ids: unknown[]): string {
  return ids
    .map((id) => {
      if (id == null) return "";
      if (typeof id === "object") {
        return Object.values(id as Record<string, unknown>).join("/");
      }
      return String(id);
    })
    .filter(Boolean)
    .join(", ");
}

function onAction(
  action: TVueTableActionInfo,
  ids: unknown[],
  result: ActionResult,
  _event?: KeyboardEvent | MouseEvent,
) {
  // Custom processor: dispatch only — no server hit. Wire the export here.
  if (action.processor === "custom" && action.name === "export-csv") {
    if (!navigator.onLine) {
      pushToast(false, "Not possible offline");
      return;
    }
    pushToast(true, `Exporting ${props.path} (${ids.length || "all"} rows)…`);
    void downloadCsv(apiPath.value, ids).catch((err) => {
      pushToast(false, `Export failed: ${err instanceof Error ? err.message : String(err)}`);
    });
    return;
  }
  if (action.processor === "custom" && action.name === "copy-invite-link") {
    const formatted = formatIds(ids.slice(0, 1));
    if (!formatted) {
      pushToast(false, "No user identifier available");
      return;
    }
    const link = `${location.origin}/invite/${encodeURIComponent(formatted)}`;
    void navigator.clipboard?.writeText(link).then(
      () => pushToast(true, `Copied invite link for ${formatted}`),
      () => pushToast(false, `Couldn't copy invite link for ${formatted}`),
    );
    return;
  }
  if (!result.ok) {
    pushToast(false, `${action.label || action.name} failed: ${result.error.message}`);
    return;
  }
  if (result.kind === "navigate") {
    // Navigate handled by Client.action(); just confirm in the toast.
    pushToast(true, `Open → ${formatIds(ids)}`);
    return;
  }
  if (result.kind === "remove") {
    const removed = (result.data as { deletedCount?: number })?.deletedCount ?? 1;
    pushToast(true, `Deleted ${removed} row(s).`);
    return;
  }
  if (result.kind === "backend") {
    // Server returns { ok, message } — ok=false is a guard rejection (not an
    // error) so render as a warning-style red toast.
    const data = result.data as { ok?: boolean; message?: string } | undefined;
    const ok = data?.ok !== false;
    const label = action.label || action.name;
    // Query-targeted run ("all matching"): `ids` is `[]`, the outcome is in
    // `result.target`.
    if (result.target) {
      pushToast(ok, `${label}: ${describeTargetOutcome(result.target, result.message)}`);
      return;
    }
    pushToast(ok, data?.message ?? result.message ?? `${label} ok`);
  }
}

type QueryTargetOutcome = NonNullable<Extract<ActionResult, { kind: "backend" }>["target"]>;

/**
 * "12 of 15 rows processed, 3 skipped" — the handler's `message` replaces the
 * lead when it returned one; skipped / failed counts are always appended.
 */
function describeTargetOutcome({ matched, summary }: QueryTargetOutcome, message?: string): string {
  if (!summary) return message ?? `${matched} matching row(s)`;
  const parts = [message ?? `${summary.processed} of ${summary.matched} rows processed`];
  if (summary.skipped.length > 0) parts.push(`${summary.skipped.length} skipped`);
  if (summary.failed.length > 0) parts.push(`${summary.failed.length} failed`);
  return parts.join(", ");
}

// Note: row-click / row-dblclick are NOT hand-wired here anymore. The
// table's default row action — declared via `@DbActionDefault` (e.g.
// `users.activate`, `customers.viewOrders` etc.) — is invoked by the
// framework's main-action path on dblclick or Enter (when not in select
// mode). Single-click is reserved for cursor placement / selection
// toggle, never the default action.

// `data-as-main-table` marks the demo's page-level `<table>` so e2e
// helpers can disambiguate it from filter-pill value-help (which also
// renders `<table class="as-table">` inside its own `<AsTableBase>`).
// Stamped via DOM after mount because the renderers wrap the `<table>`
// in their own outer divs, so a template attr would land on the wrap
// instead. Re-runs on `kind` / `path` change since each remounts the
// renderer (`:key="path"` on `<AsTableRoot>`).
const tableWrapEl = useTemplateRef<HTMLElement>("tableWrap");
watch(
  [tableWrapEl, kind, () => props.path],
  async () => {
    await nextTick();
    const table = tableWrapEl.value?.querySelector("table.as-table");
    table?.setAttribute("data-as-main-table", "true");
  },
  { immediate: true },
);
</script>

<template>
  <div class="flex flex-col flex-1 min-h-0 min-w-0">
    <div v-if="!meLoaded" class="flex-1 grid place-items-center text-current/60" aria-busy="true">
      Loading…
    </div>
    <AsTableRoot
      v-else
      :key="path"
      v-model:url-query="urlQuery"
      :url-query-sync="urlQuerySync"
      :url="`/api/db/tables/${apiPath}`"
      :types="types"
      :components="components"
      :limit="limit"
      :block-size="tableMeta?.blockSize"
      :row-value-fn="rowValueFn"
      :selection-persistence="selection?.persistence"
      :refresh-on-action="true"
      :force-filters="forceFilters"
      :block-query="holdQueries"
      :select-all-matching="tableMeta?.selectAllMatching === true"
      :preset="preset"
      class="flex-1 flex flex-col min-h-0 min-w-0"
      @action="onAction"
    >
      <template #default="{ loadingMetadata, tableDef }">
        <TableToolbar
          :title="label"
          :table-def="tableDef"
          :select-mode="select"
          :can-toggle-select="canWrite && !selection"
          :filters-overflow="tableMeta?.filtersOverflow"
          :export-file="tableMeta?.exportFile"
          @toggle-select-mode="toggleSelectMode"
        />

        <ViewsPlace
          v-if="tableMeta?.presetsInBrowser && me"
          v-model:moved="areMoved"
          :user="me.username"
        />

        <div
          v-if="hostScope"
          class="demo-host-scope flex items-center gap-$m mx-$l mb-$s text-callout"
          data-testid="host-scope"
        >
          <span class="text-current/60">{{ hostScope.key }}</span>
          <div class="flex items-center gap-$xs" role="group" aria-label="Status scope">
            <button
              v-for="opt in [undefined, ...hostScope.options]"
              :key="opt ?? 'all'"
              type="button"
              class="demo-scope-btn px-$s h-fingertip-s rounded-base border-1 cursor-pointer"
              :class="scopeValue === opt ? 'scope-primary c8-filled' : 'layer-0'"
              :aria-pressed="scopeValue === opt"
              @click="setScope(opt)"
            >
              {{ opt ?? "All" }}
            </button>
          </div>
          <label class="flex items-center gap-$xs">
            <input v-model="holdQueries" type="checkbox" class="demo-hold-queries" />
            Hold queries
          </label>
        </div>

        <div
          v-if="selection"
          class="demo-selection-controls flex items-center gap-$m mx-$l mb-$s text-callout"
        >
          <label class="flex items-center gap-$xs">
            Select on
            <select v-model="selectOn" class="demo-select-on" aria-label="Select on">
              <option value="row">row</option>
              <option value="control">control</option>
            </select>
          </label>
          <label class="flex items-center gap-$xs">
            <input v-model="customSelectControls" type="checkbox" class="demo-custom-select" />
            Custom selection controls
          </label>
        </div>

        <div
          ref="tableWrap"
          data-testid="table-wrap"
          class="relative flex flex-col flex-1 mx-$l mb-$l min-h-0 min-w-0 border-1 rounded-r2 layer-0 overflow-hidden"
        >
          <AsWindowTable
            v-if="kind === 'window'"
            :select="select"
            :select-on="selectOn"
            :row-selectable="selection?.rowSelectable"
            :row-delete="canDeleteRows"
            :cell-status="tableMeta?.cellStatus"
            :row-status="tableMeta?.rowStatus"
            :quick-view="tableMeta?.quickView"
            :column-menu="columnMenu"
          />
          <AsTable
            v-else
            :select="select"
            :select-on="selectOn"
            :row-selectable="selection?.rowSelectable"
            :row-delete="canDeleteRows"
            :cell-status="tableMeta?.cellStatus"
            :row-status="tableMeta?.rowStatus"
            :quick-view="tableMeta?.quickView"
            :column-menu="columnMenu"
            :row-actions-column="actionsColumn"
            sticky-header
            :virtual-row-height="36"
            :virtual-overscan="10"
          >
            <!-- Custom selection controls (`#header-__select` / `#cell-__select`). -->
            <template
              v-if="customSelectControls"
              #header-__select="{ state: allState, toggle, selectedCount }"
            >
              <button
                v-if="allState"
                type="button"
                class="demo-select-all"
                role="checkbox"
                :aria-checked="
                  allState === 'all' ? 'true' : allState === 'some' ? 'mixed' : 'false'
                "
                aria-label="Select all rows"
                :data-state="allState"
                @click.stop="toggle"
              >
                {{ selectedCount }}
              </button>
            </template>
            <template
              v-if="customSelectControls"
              #cell-__select="{ selected, selectable, reason, toggle, index }"
            >
              <button
                type="button"
                class="demo-select-row"
                role="checkbox"
                :aria-checked="selected ? 'true' : 'false'"
                aria-label="Select row"
                :disabled="!selectable"
                :title="reason"
                :data-index="index"
                @click.stop="toggle"
              >
                {{ selected ? "on" : "off" }}
              </button>
            </template>
          </AsTable>
          <div
            v-if="loadingMetadata"
            class="absolute inset-0 grid place-items-center text-current/60"
          >
            Loading…
          </div>
        </div>

        <!-- Sits outside the bordered table wrap so its status row
             (`Loading more…` / `All N rows loaded`) renders below the
             table chrome. See `InfiniteScroll.vue` for the bridge contract. -->
        <InfiniteScroll v-if="kind === 'infinite-scroll'" :container="tableWrapEl" />

        <TablePagination
          v-if="kind !== 'window' && kind !== 'infinite-scroll' && mode === 'pagination'"
        />
      </template>
    </AsTableRoot>
  </div>
</template>
