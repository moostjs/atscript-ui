<script setup lang="ts" generic="V extends string">
import { useAsTexts } from "@atscript/vue-form/locale";
import AsGroupingMenuItem from "./as-grouping-menu-item.vue";

/** The functions of a total or the periods of a level, as items of `<AsGroupingMenu>`. */
defineProps<{
  /** `taken`: another column has it. */
  choices: readonly { value: V; label: string; taken?: boolean }[];
  chosen: V | undefined;
}>();
const emit = defineEmits<{ select: [value: V] }>();
const { t } = useAsTexts();
</script>

<template>
  <AsGroupingMenuItem
    v-for="{ value, label, taken } of choices"
    :key="value"
    :label="label"
    :checked="value === chosen"
    :disabled="taken"
    :note="taken ? t('UI_GROUP_FN_TAKEN') : undefined"
    @select="emit('select', value)"
  />
</template>
