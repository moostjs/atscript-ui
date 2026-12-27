<script setup lang="ts">
import type { Slots } from "vue";
import {
  groupWayOf,
  type GroupLink,
  type GroupRow,
  type GroupWayOptions,
  type TotalCell,
  type TotalHeader,
} from "@atscript/ui-core/table";
import type { SelectionQuery } from "@atscript/ui-table";
import { useAsTexts } from "@atscript/vue-form/locale";
import { AsTableSlot } from "./as-table-slot";

/**
 * A group and its numbers. A component of its own: a group that is opened renders none of the
 * others. The slots are those of the table, as a prop, and `slotRev` says when they are others.
 *
 * @internal
 */
const props = defineProps<{
  row: GroupRow;
  /** Of several levels it is the top one, and its rows are a level too. */
  isTop: boolean;
  wayOptions: GroupWayOptions;
  /** In the order of `row.cells`; only the slot `total` needs them. */
  totals: TotalHeader[] | undefined;
  /** Of the last level, where the slot `rows` takes its place: which rows are in it. */
  filter: SelectionQuery | undefined;
  slots: Slots;
  slotRev: number;
}>();
const emit = defineEmits<{
  (e: "toggle"): void;
  (e: "open"): void;
  (e: "follow", link: GroupLink, event: MouseEvent): void;
}>();
const { t } = useAsTexts();

/** Where its page is, when it leads to one. */
function pageOf() {
  const { opens, link } = groupWayOf(props.row, props.wayOptions);
  return opens === "page" ? link!.href : undefined;
}

/** The element in the first cell: a button where there is something to open. */
function openerOf(row: GroupRow) {
  if (row.canOpen) {
    return {
      is: "button",
      attrs: {
        type: "button",
        "aria-expanded": row.open,
        "aria-busy": row.loading || undefined,
        onClick: () => emit("toggle"),
      },
      icon: row.loading ? "i-as-loading" : row.open ? "i-as-chevron-down" : "i-as-chevron-right",
    };
  }
  const { opens, link } = groupWayOf(row, props.wayOptions);
  if (!opens) return { is: "div" };
  if (opens === "page") {
    const onClick = (event: MouseEvent) => emit("follow", link!, event);
    return { is: "a", attrs: { href: link!.href, onClick }, icon: "i-as-arrow-right" };
  }
  return {
    is: "button",
    attrs: {
      type: "button",
      "aria-haspopup": opens === "dialog" ? "dialog" : undefined,
      onClick: () => emit("open"),
    },
    icon: "i-as-rows",
  };
}

const lineProps = (
  { total, column }: TotalHeader,
  { entry, text }: TotalCell["lines"][number],
) => ({ row: props.row, total, column, entry, text });
</script>

<template>
  <tr :class="{ 'as-analytical-table-row-top': isTop }" :style="{ '--as-group-level': row.level }">
    <th scope="row" class="as-analytical-table-group">
      <AsTableSlot
        v-if="filter"
        :slots="slots"
        name="rows"
        :scope="{ row, text: row.text, filter, href: pageOf(), open: () => emit('open') }"
      />
      <template v-else>
        <component
          :is="opener.is"
          v-for="opener of [openerOf(row)]"
          :key="opener.is"
          class="as-analytical-table-group-label"
          v-bind="opener.attrs"
        >
          <span
            class="as-analytical-table-toggle"
            :class="opener.icon"
            :aria-hidden="opener.icon ? true : undefined"
          />
          <span
            class="as-analytical-table-group-text"
            :class="{
              'as-analytical-table-group-empty': row.isEmpty,
              'as-analytical-table-group-link': opener.is === 'a',
            }"
            ><span v-if="row.parents" class="as-sr-only">{{ `${row.parents} / ` }}</span
            ><AsTableSlot
              v-if="slots.group"
              :slots="slots"
              name="group"
              :scope="{ row, text: row.text }"
              >{{ row.text }}</AsTableSlot
            ><template v-else>{{ row.text }}</template></span
          >
          <span v-if="!row.canOpen && opener.icon" class="as-sr-only"
            >, {{ t("UI_GROUP_SHOW_ROWS") }}</span
          >
        </component>
      </template>
    </th>
    <td v-for="(cell, i) of row.cells" :key="cell.key" class="as-cell-number">
      <span v-for="line of cell.lines" :key="line.key" class="as-analytical-table-line"
        ><AsTableSlot
          v-if="totals && totals[i]"
          :slots="slots"
          name="total"
          :scope="lineProps(totals[i], line)"
          >{{ line.text }}</AsTableSlot
        ><template v-else>{{ line.text }}</template></span
      >
    </td>
    <td v-if="row.cells.length === 0" />
  </tr>
</template>
