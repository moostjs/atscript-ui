<script setup lang="ts">
import { injectComboboxRootContext, injectListboxRootContext } from "reka-ui";
import { watch } from "vue";

/**
 * Inside a Reka combobox of one value: in an open list the user has not touched yet, the mark is
 * on the selected option, else on none. Reka marks the first one, which Enter would pick.
 */
const props = defineProps<{ untouched: boolean; rows: unknown }>();
const { highlightedElement: marked, modelValue, changeHighlight } = injectListboxRootContext();
const combobox = injectComboboxRootContext();

// All that moves the mark or what it belongs on, as Reka may mark the one it had marked.
watch(
  [() => props.untouched, marked, modelValue, () => props.rows],
  ([untouched]) => {
    if (!untouched) return;
    const selected = document
      .getElementById(combobox.contentId)
      ?.querySelector<HTMLElement>("[role=option][data-state=checked]");
    if (!selected) marked.value = null;
    else if (selected !== marked.value) changeHighlight(selected);
  },
  { flush: "post" },
);
</script>

<template><slot /></template>
