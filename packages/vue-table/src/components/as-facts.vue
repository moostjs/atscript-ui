<script setup lang="ts">
import { computed } from "vue";
import type { TableDef } from "@atscript/ui";
import type { Fact } from "@atscript/ui-table";
import { useAsFacts } from "../composables/use-as-facts";

/**
 * Some fields of one record, each with its name, written as a table writes them:
 * `<AsFacts :type="Customer" :row="customer" :fields="['city', 'openAmount']" />`. Works anywhere on
 * a page, with a table or without.
 */
const props = defineProps<{
  /** The compiled type of the record. */
  type?: TableDef["type"];
  /** The record; without one the names stand there alone, for as long as it loads. */
  row?: object | null;
  /** The paths of the fields, in this order. Default: those with `@ui.dict.attr`. */
  fields?: readonly string[];
  /** In place of `type`, `row` and `fields`: the names and texts themselves (`recordFacts`). */
  facts?: readonly Fact[];
  /** The record is on its way: a bar in place of each value that is missing. */
  loading?: boolean;
}>();

const own = useAsFacts(
  () => props.type,
  () => props.row,
  () => props.fields,
);
const shown = computed(() => props.facts ?? own.value);
</script>

<template>
  <dl class="as-facts" :aria-busy="loading || undefined">
    <template v-for="fact in shown" :key="fact.path">
      <dt class="as-facts-label">{{ fact.label }}</dt>
      <dd class="as-facts-value" :class="{ 'as-facts-number': fact.isNumber }">
        <span v-if="fact.text === undefined && loading" class="as-facts-bar" />
        <span v-else-if="fact.text === ''" class="as-facts-empty">–</span>
        <!-- A space keeps the line, so that nothing moves when the value comes. -->
        <template v-else>{{ fact.text ?? "\u00a0" }}</template>
      </dd>
    </template>
  </dl>
</template>
