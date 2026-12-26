<script setup lang="ts">
import type { PeriodUnit, TotalFn } from "@atscript/ui";
import type { TableGrouping } from "@atscript/ui-table";
import { useAsTexts } from "@atscript/vue-form/locale";
import { useAsGroupingConfig } from "../../composables/use-as-grouping";

/** The tab "Groups and totals" of the settings: the levels and the totals of a copy of the grouping. */
const model = defineModel<TableGrouping | null>({ default: null });

const { t } = useAsTexts();
const { levels, totals, message } = useAsGroupingConfig(model);
const valueOf = (event: Event) => (event.target as HTMLSelectElement).value;
</script>

<template>
  <div class="as-grouping-config">
    <section
      v-for="{ list, name, add } of [
        { list: levels, name: 'UI_GROUP_BY', add: 'UI_GROUP_ADD_LEVEL' },
        { list: totals, name: 'UI_GROUP_TOTALS', add: 'UI_GROUP_ADD_TOTAL' },
      ]"
      :key="name"
      :aria-label="t(name)"
    >
      <ol :aria-label="t(name)">
        <li v-for="row of list.rows.value" :key="row.id" :data-as-row="row.id">
          <span>{{ row.label }}</span>
          <select
            v-if="'periods' in row && row.period"
            class="as-grouping-config-period"
            :aria-label="`${t('UI_GROUP_PERIOD')}: ${row.label}`"
            :value="row.period"
            @change="levels.setPeriod(row.id, valueOf($event) as PeriodUnit)"
          >
            <option v-for="{ value, label } of row.periods" :key="value" :value="value">
              {{ label }}
            </option>
          </select>
          <select
            v-else-if="'fns' in row && row.next"
            class="as-grouping-config-period"
            :aria-label="row.label"
            :value="row.total.fn"
            @change="totals.setFn(row.id, valueOf($event) as TotalFn)"
          >
            <option
              v-for="{ value, label, taken } of row.fns"
              :key="value"
              :value="value"
              :disabled="taken"
            >
              {{ label }}
            </option>
          </select>
          <button
            type="button"
            class="as-grouping-btn"
            :aria-label="`${t('UI_REMOVE')} ${row.label}`"
            @click="list.remove(row.id)"
          >
            <span class="i-as-close" aria-hidden="true" />
          </button>
        </li>
      </ol>
      <div role="group" :aria-label="t(add)">
        <button
          v-for="{ field, label, again } of list.addable.value"
          :key="field"
          type="button"
          class="as-grouping-btn"
          @click="list.add(field)"
        >
          {{ again ? `${label} ${t("UI_GROUP_AGAIN")}` : label }}
        </button>
      </div>
    </section>
    <span class="as-sr-only" role="status">{{ message }}</span>
  </div>
</template>
