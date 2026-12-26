<script setup lang="ts" generic="V extends string">
import type { ExportOption } from "@atscript/ui-core/table";
import { useId } from "vue";

/** One of a few, of which one can be seen to be chosen: radio buttons in a row. */
defineProps<{
  label: string;
  options: readonly ExportOption<V>[];
  /** `undefined`: none of them. */
  value: V | undefined;
  disabled?: boolean;
  /** Stands behind them. */
  note?: string;
}>();
const emit = defineEmits<{ pick: [value: V] }>();
const id = useId();
</script>

<template>
  <div class="as-export-dialog-row" role="radiogroup" :aria-labelledby="id">
    <span :id="id" class="as-export-dialog-label">{{ label }}</span>
    <div class="as-export-dialog-segment">
      <label v-for="one in options" :key="one.value" class="as-export-dialog-option">
        <input
          type="radio"
          class="as-export-dialog-radio"
          :name="id"
          :value="one.value"
          :checked="one.value === value"
          :disabled="disabled"
          @change="emit('pick', one.value)"
        />
        <span>{{ one.text }}</span>
      </label>
    </div>
    <span v-if="note" class="as-export-dialog-note">{{ note }}</span>
  </div>
</template>
