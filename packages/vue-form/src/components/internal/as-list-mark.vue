<script setup lang="ts">
import { injectListboxRootContext } from "reka-ui";
import { watch } from "vue";

/**
 * Inside a Reka combobox of one value: in an open list the user has not touched yet, the mark is
 * on the selected option, else on none. Reka marks the first one, which Enter would pick.
 */
const props = defineProps<{ untouched: boolean }>();
const { highlightedElement: marked, changeHighlight } = injectListboxRootContext();

watch(
  () => (props.untouched ? marked.value : null),
  (option) => {
    if (!option || option.dataset.state === "checked") return;
    const list = option.closest("[role=listbox]") ?? option.parentElement;
    const selected = list?.querySelector<HTMLElement>("[role=option][data-state=checked]");
    if (selected) changeHighlight(selected);
    else marked.value = null;
  },
  { flush: "post" },
);
</script>

<template><slot /></template>
