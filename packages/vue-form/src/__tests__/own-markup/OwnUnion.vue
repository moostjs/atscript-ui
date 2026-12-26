<script setup lang="ts">
import { variantLabel, type FormFieldDef } from "@atscript/ui";
import {
  AsFieldScope,
  useAsField,
  useAsFocusFirstAfter,
  useAsLocale,
  useAsUnion,
} from "../../index";
import OwnField from "./OwnField.vue";

const props = defineProps<{ field: FormFieldDef; index?: number }>();
const { title, hidden, error, position, path, isDirty, disabled, readonly } = useAsField(
  () => props.field,
);
const union = useAsUnion(() => props.field, { position });
const { unionField, localUnionIndex, innerField, optionalEnabled } = union;
const { t } = useAsLocale();
const focus = useAsFocusFirstAfter();
</script>

<template>
  <fieldset
    v-if="!hidden"
    :ref="focus.rootRef"
    :data-path="path"
    :data-dirty="isDirty"
    :data-error="error"
  >
    <legend>{{ title }}</legend>
    <label v-for="(variant, at) in unionField?.unionVariants" :key="at">
      <input
        type="radio"
        :name="path"
        :checked="optionalEnabled && at === localUnionIndex"
        :disabled="disabled || readonly"
        @change="focus.runAndFocusNew(() => union.changeVariant(at))"
      />
      {{ variantLabel(variant, t) }}
    </label>
    <AsFieldScope v-if="optionalEnabled && innerField" :key="localUnionIndex" :position="position">
      <OwnField :field="innerField" />
    </AsFieldScope>
    <em v-if="error" role="alert">{{ error }}</em>
  </fieldset>
</template>
