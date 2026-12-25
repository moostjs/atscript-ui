<script setup lang="ts">
import { computed } from "vue";
import type { TAsComponentProps, TAsInputmodeProps } from "../types";
import AsFieldShell from "./as-field-shell.vue";
import AsInputControl from "../internal/as-input-control.vue";
import AsNumberText from "../internal/as-number-text.vue";

/**
 * Default number renderer — single input with optional leading prefix
 * pill and trailing suffix pill. Shares the merged-chrome family with
 * `AsDecimal`, without its integer/decimal split.
 *
 * Picks up `prefix` (resolved at AsField from `@ui.form.prefix` /
 * `.ref` / currency) and `suffix` (`@ui.form.suffix` / `.ref` /
 * `@db.unit*`) as plain string props.
 *
 * **Without an adornment** it delegates to `AsInputControl` with the standard
 * input chrome instead of the merged-chrome shell: the browser's
 * `<input type="number">`, or a text input for a `decimal` or a `long`, whose
 * exact text a number input would round.
 */
const props = defineProps<TAsComponentProps & TAsInputmodeProps>();

const shellTitle = computed(() => props.currencyCode ?? props.unitCode ?? undefined);
</script>

<template>
  <AsFieldShell v-bind="$props">
    <template #default="{ inputId }">
      <!-- Adornment path: bordered shell with prefix / suffix pills. The
           shell paints whenever AsField saw an adornment-driving
           annotation on the field — even when the resolved prefix/suffix
           is currently empty (sibling-ref source not selected yet),
           keeping the layout stable. -->
      <div
        v-if="hasAdornment"
        class="as-number"
        :class="{ error: !!error, required }"
        :title="shellTitle"
      >
        <span v-if="prefixIcon" class="as-prefix-icon" :class="prefixIcon" aria-hidden="true" />
        <span v-if="prefix" class="as-prefix" aria-hidden="true">{{ prefix }}</span>
        <AsNumberText v-bind="$props" :input-id="inputId" input-class="as-number-input" />
        <span v-if="suffix" class="as-suffix" aria-hidden="true">{{ suffix }}</span>
        <span v-if="suffixIcon" class="as-suffix-icon" :class="suffixIcon" aria-hidden="true" />
      </div>
      <!-- No adornment: the plain control. `type`: also for a type of the app's own mapped here. -->
      <AsInputControl v-else v-bind="$props" type="number" :input-id="inputId" />
    </template>
  </AsFieldShell>
</template>
