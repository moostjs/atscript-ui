<script setup lang="ts">
import { useId } from "vue";
import type { AddableField } from "@atscript/ui-core/table";
import { useAsTexts } from "@atscript/vue-form/locale";
import type { AsGroupingLists } from "../../composables/use-as-grouping";

/** The fields that can be added to the levels or the totals. */
const props = defineProps<{
  list: AsGroupingLists["levels"] | AsGroupingLists["totals"];
  label: string;
  /** Shows `label` above it. */
  titled?: boolean;
}>();
const emit = defineEmits<{ add: [field: AddableField["field"], button: HTMLElement] }>();

const { t } = useAsTexts();
const titleId = useId();

/** It empties the search first, and closes what it stands in when it is empty. */
function onEscape(event: KeyboardEvent) {
  const { search } = props.list;
  if (!search.value) return;
  search.value = "";
  event.stopPropagation();
}
</script>

<template>
  <p v-if="titled" :id="titleId" class="as-add-list-title">{{ label }}</p>
  <div v-if="list.hasSearch.value" class="as-add-list-search">
    <span class="as-orderable-list-search-icon i-as-search" aria-hidden="true" />
    <input
      v-model="list.search.value"
      type="text"
      class="as-orderable-list-search"
      :placeholder="t('UI_SEARCH_PLACEHOLDER')"
      :aria-label="t('UI_SEARCH_PLACEHOLDER')"
      @keydown.esc="onEscape"
    />
  </div>
  <ul
    v-if="list.addable.value.length > 0"
    class="as-add-list"
    role="list"
    :aria-labelledby="titled ? titleId : undefined"
    :aria-label="titled ? undefined : label"
  >
    <li
      v-for="{ field, label: name, again } of list.addable.value"
      :key="field"
      class="as-add-list-item"
      data-as-name-box
    >
      <button
        type="button"
        class="as-add-list-btn"
        @click="emit('add', field, $event.currentTarget as HTMLElement)"
      >
        <span class="as-add-list-icon i-as-plus" aria-hidden="true" />
        <span class="as-add-list-name" :data-as-name="name"
          >{{ name
          }}<template v-if="again"
            >{{ " " }}<span class="as-add-list-hint">{{ t("UI_GROUP_AGAIN") }}</span></template
          ></span
        >
      </button>
    </li>
  </ul>
  <p v-else class="as-add-list-none">{{ t("UI_GROUP_NOTHING_FOUND") }}</p>
</template>
