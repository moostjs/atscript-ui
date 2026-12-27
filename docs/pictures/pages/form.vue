<script setup lang="ts">
import type { TAtscriptAnnotatedType } from "@atscript/typescript/utils";
import {
  AsConsentArray,
  AsCopy,
  AsPasswordRules,
  AsQrCode,
  AsSsoProviders,
} from "@atscript/vue-aooth";
import {
  AsForm,
  type AsFormExposed,
  createAsFormDef,
  createDefaultTypes,
  provideAsLocale,
} from "@atscript/vue-form";
import { AsRefPicker } from "@atscript/vue-table";
import { onMounted, ref } from "vue";
import ParcelsSection from "../ParcelsSection.vue";

/** A form of `type`, with `values` over its start values. */
const props = defineProps<{
  type: TAtscriptAnnotatedType;
  values?: object;
  /** What the server has: then the form edits it, and `values` are the changes of the user. */
  stored?: object;
  /** What the server has by now. */
  fresh?: object;
  notice?: string;
  /** A class of `shell.css` around it. */
  look?: string;
  errors?: Record<string, string>;
  context?: object;
  /** With its button. */
  submit?: boolean;
  /** Its width in px. A form of a few fields is not as wide as the page. */
  width?: number;
  /** Smaller, to show a wide form on a phone. */
  zoom?: number;
  open?: boolean;
  language?: string;
  /** References with a dialog. */
  dialogs?: boolean;
  /** Shows the places around the fields, with their names. */
  places?: string[];
}>();

const types = createDefaultTypes();
if (props.dialogs) types.ref = AsRefPicker;
const components = {
  AsConsentArray,
  AsCopy,
  AsPasswordRules,
  AsQrCode,
  AsSsoProviders,
  parcels: ParcelsSection,
};
provideAsLocale(() => props.language ?? "en-US");

const { def, formData } = createAsFormDef(props.type, undefined, {
  mode: props.stored ? "edit" : "create",
});
formData.value = {
  ...(formData.value as object),
  ...props.stored,
  ...(!props.stored && props.values),
};

const form = ref<AsFormExposed<typeof formData>>();
onMounted(() => {
  if (props.stored) Object.assign(formData.value as object, props.values);
  if (props.fresh) form.value!.rebaseOnto({ value: props.fresh });
});
</script>

<template>
  <main
    class="shop-page"
    :class="look"
    :style="{ maxWidth: width && `${width}px`, margin: '0 auto', zoom }"
  >
    <p v-if="notice" class="shop-notice" role="status">{{ notice }}</p>
    <AsForm
      ref="form"
      :def="def"
      :form-data="formData"
      :form-context="context"
      :types="types"
      :components="components"
      :errors="errors"
      :hide-submit="!submit"
      :default-open-sections="open"
      :track-changes="stored !== undefined"
    >
      <template v-for="place in places" :key="place" #[`form.${place}`]>
        <div class="shop-place">{{ place }}</div>
      </template>
    </AsForm>
  </main>
</template>
