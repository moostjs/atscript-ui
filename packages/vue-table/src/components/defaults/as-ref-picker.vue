<script setup lang="ts">
import { ref } from "vue";
import { AsRef, type TAsComponentProps } from "@atscript/vue-form";
import { useAsTexts } from "@atscript/vue-form/locale";
import { ignoreHeldEnter } from "@atscript/ui-core/form";
import AsValueHelpDialog from "./as-value-help-dialog.vue";

/**
 * The reference field with a picker dialog: `AsRef` plus a
 * button after the input and a "See all" entry under its list, both opening
 * `AsValueHelpDialog` with the typed text as its search. A row picked there
 * goes through the field's one pick path (`selectItem`), so the binding's
 * fills apply. Register it for the `ref` type: `{ ...createDefaultTypes(),
 * ref: AsRefPicker }`.
 */
const props = defineProps<TAsComponentProps>();
const { t } = useAsTexts();

const dialogOpen = ref(false);
const dialogSearch = ref("");
// "See all" sits in the list, gone once the dialog opens: the dialog gives the focus back
// to the field's input instead. The trailing button stays and gets it back itself.
let returnFocus: (() => void) | undefined;

function browse(searchText: string, close: () => void, focus?: () => void) {
  close();
  returnFocus = focus;
  dialogSearch.value = searchText;
  dialogOpen.value = true;
}

function onCloseAutoFocus(event: Event) {
  if (!returnFocus) return;
  event.preventDefault();
  returnFocus();
}

const canPick = () => !props.disabled && !props.readonly;
</script>

<template>
  <AsRef v-bind="$props">
    <template #trailing="{ searchText, selectItem, scope, clientFactory, close }">
      <template v-if="valueHelp && canPick()">
        <button
          type="button"
          class="as-ref-picker-browse"
          :aria-label="t('UI_FORM_BROWSE', { field: label ?? name ?? '' })"
          :title="t('UI_FORM_BROWSE', { field: label ?? name ?? '' })"
          @keydown="ignoreHeldEnter"
          @click="browse(searchText, close)"
        >
          <span class="i-as-value-help" aria-hidden="true" />
        </button>
        <AsValueHelpDialog
          v-model:open="dialogOpen"
          :info="valueHelp"
          :scope="scope"
          :search="dialogSearch"
          :title="label ?? name"
          :client-factory="clientFactory"
          @pick="selectItem"
          @close-auto-focus="onCloseAutoFocus"
        />
      </template>
    </template>
    <template #list-end="{ searchText, close, focus }">
      <button
        v-if="valueHelp && canPick()"
        type="button"
        class="as-ref-picker-see-all"
        @click="browse(searchText, close, focus)"
      >
        {{ t("UI_FORM_SEE_ALL") }}
      </button>
    </template>
  </AsRef>
</template>
