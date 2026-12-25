<script setup lang="ts">
import { onBeforeUnmount } from "vue";
import type { ColumnDef } from "@atscript/ui";
import type { ColumnWidthEntry, FilterCondition } from "@atscript/ui-table";
import { createColumnMenu } from "@atscript/ui-core/table";
import {
  DropdownMenuRoot,
  DropdownMenuTrigger,
  DropdownMenuPortal,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  Slot,
} from "reka-ui";
import type { ColumnMenuConfig } from "../../types";
import { useAsTexts } from "@atscript/vue-form/locale";
import { useLazyOverlay } from "../../composables/use-lazy-overlay";

const props = defineProps<{
  column: ColumnDef;
  order?: "asc" | "desc" | null;
  filters?: FilterCondition[];
  config: ColumnMenuConfig;
  widthEntry?: ColumnWidthEntry;
  /** Makes the column as wide as its content. Without it there is no such entry. */
  onFitWidth?: () => void;
}>();

const { t } = useAsTexts();
// The menu mounts on its first open; until then the slot renders alone.
const { open, mounted, closedTrigger, onTriggerMounted, onOpenAutoFocus, onRootUnmounted } =
  useLazyOverlay("menu");

const emit = defineEmits<{
  (e: "sort", direction: "asc" | "desc" | null): void;
  (e: "hide"): void;
  (e: "filter"): void;
  (e: "filters-off"): void;
  (e: "reset-width"): void;
}>();

const menu = createColumnMenu({
  open,
  column: () => props.column,
  order: () => props.order,
  filters: () => props.filters,
  config: () => props.config,
  widthEntry: () => props.widthEntry,
  onSort: (direction) => emit("sort", direction),
  onFilter: () => emit("filter"),
  onFiltersOff: () => emit("filters-off"),
  onFitWidth: () => props.onFitWidth,
  onResetWidth: () => emit("reset-width"),
  onHide: () => emit("hide"),
});
onBeforeUnmount(menu.start());
const { showSort, showFilters, showFitWidth, showResetWidth, showHide, hasAnyItem, filledCount } =
  menu;
</script>

<template>
  <slot v-if="!hasAnyItem" :open="false" :hasMenu="false" />
  <Slot v-else-if="!mounted" v-bind="closedTrigger">
    <slot :open="false" :hasMenu="true" />
  </Slot>
  <DropdownMenuRoot v-else :modal="false" v-model:open="open" @vue:unmounted="onRootUnmounted">
    <DropdownMenuTrigger as-child @vue:mounted="onTriggerMounted">
      <slot :open="open" :hasMenu="true" />
    </DropdownMenuTrigger>
    <DropdownMenuPortal>
      <DropdownMenuContent
        class="as-column-menu-content"
        :side-offset="4"
        align="start"
        @open-auto-focus="onOpenAutoFocus"
      >
        <template v-if="showSort">
          <div class="as-column-menu-label">{{ t("UI_TABLE_SORT") }}</div>
          <DropdownMenuItem
            class="as-column-menu-item"
            :class="{ 'as-column-menu-item-active': order === 'asc' }"
            @select="menu.sort('asc')"
          >
            <span class="as-column-menu-item-icon i-as-arrow-up" aria-hidden="true" />
            <span class="as-column-menu-item-label">{{ t("UI_TABLE_ASCENDING") }}</span>
            <span class="as-column-menu-item-hint">A</span>
          </DropdownMenuItem>
          <DropdownMenuItem
            class="as-column-menu-item"
            :class="{ 'as-column-menu-item-active': order === 'desc' }"
            @select="menu.sort('desc')"
          >
            <span class="as-column-menu-item-icon i-as-arrow-down" aria-hidden="true" />
            <span class="as-column-menu-item-label">{{ t("UI_TABLE_DESCENDING") }}</span>
            <span class="as-column-menu-item-hint">D</span>
          </DropdownMenuItem>
        </template>
        <DropdownMenuSeparator
          v-if="showSort && (showFilters || showHide)"
          class="as-column-menu-separator"
        />
        <DropdownMenuItem
          v-if="showFilters"
          class="as-column-menu-item"
          :class="{ 'as-column-menu-item-active': filledCount > 0 }"
          @select="emit('filter')"
        >
          <span class="as-column-menu-item-icon i-as-filter" aria-hidden="true" />
          <span class="as-column-menu-item-label">{{ t("UI_TABLE_FILTER_MENU") }}</span>
          <span v-if="filledCount" class="as-column-menu-item-badge">{{ filledCount }}</span>
          <span class="as-column-menu-item-hint">F</span>
        </DropdownMenuItem>
        <DropdownMenuItem
          v-if="showFilters && filledCount"
          class="as-column-menu-item"
          @select="emit('filters-off')"
        >
          <span class="as-column-menu-item-icon i-as-close" aria-hidden="true" />
          <span class="as-column-menu-item-label">{{ t("UI_TABLE_CLEAR_FILTERS") }}</span>
          <span class="as-column-menu-item-hint">C</span>
        </DropdownMenuItem>
        <DropdownMenuSeparator
          v-if="showFilters && (showFitWidth || showResetWidth || showHide)"
          class="as-column-menu-separator"
        />
        <DropdownMenuItem v-if="showFitWidth" class="as-column-menu-item" @select="onFitWidth?.()">
          <span class="as-column-menu-item-icon i-as-columns" aria-hidden="true" />
          <span class="as-column-menu-item-label">{{ t("UI_TABLE_FIT_WIDTH") }}</span>
          <span class="as-column-menu-item-hint">T</span>
        </DropdownMenuItem>
        <DropdownMenuItem
          v-if="showResetWidth"
          class="as-column-menu-item"
          @select="emit('reset-width')"
        >
          <span class="as-column-menu-item-icon i-as-refresh" aria-hidden="true" />
          <span class="as-column-menu-item-label">{{ t("UI_TABLE_RESET_WIDTH") }}</span>
          <span class="as-column-menu-item-hint">W</span>
        </DropdownMenuItem>
        <DropdownMenuSeparator
          v-if="(showFitWidth || showResetWidth) && showHide"
          class="as-column-menu-separator"
        />
        <DropdownMenuItem
          v-if="showHide"
          class="as-column-menu-item as-column-menu-item-danger"
          @select="emit('hide')"
        >
          <span class="as-column-menu-item-icon i-as-eye-slash" aria-hidden="true" />
          <span class="as-column-menu-item-label">{{ t("UI_TABLE_HIDE_COLUMN") }}</span>
          <span class="as-column-menu-item-hint">H</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenuPortal>
  </DropdownMenuRoot>
</template>
