<script setup lang="ts">
import { computed } from "vue";
import { factTracks, type SingleRow } from "@atscript/ui-core/table";
import { useTableContext } from "../../composables/use-table-state";

/** The content of a single row below its group: what it says of itself, and its numbers. */
const props = defineProps<{ row: SingleRow }>();
const emit = defineEmits<{ (e: "open", event: MouseEvent): void }>();

const { state } = useTableContext();
const tracks = computed(() => ({
  "--as-group-facts": factTracks(props.row.facts, state.columnWidths.value),
}));
const opener = computed(() => {
  const { opens, href } = props.row;
  if (!opens) return { is: "span" };
  const onClick = (event: MouseEvent) => emit("open", event);
  return opens === "link"
    ? { is: "a", attrs: { href, onClick } }
    : { is: "button", attrs: { type: "button", onClick } };
});
/** An empty text would leave nothing to press. */
const NOTHING = "–";
</script>

<template>
  <th scope="row" class="as-analytical-table-group">
    <div class="as-group-row" :style="tracks">
      <div v-if="row.index === 0" class="as-group-row-labels" aria-hidden="true">
        <span v-for="{ path, label } of row.facts" :key="path" class="as-group-row-label">{{
          label
        }}</span>
      </div>
      <div class="as-group-row-facts">
        <component
          :is="i === 0 ? opener.is : 'span'"
          v-for="({ path, label, text }, i) of row.facts"
          :key="path"
          class="as-group-row-fact"
          :class="{ 'as-group-row-name': i === 0 }"
          data-as-name
          v-bind="i === 0 ? opener.attrs : undefined"
          ><span class="as-sr-only">{{ `${label}: ` }}</span>{{ text || NOTHING }}</component
        >
      </div>
    </div>
  </th>
  <td v-for="cell of row.cells" :key="cell.key" class="as-cell-number">{{ cell.text }}</td>
  <td v-if="row.cells.length === 0" />
</template>
