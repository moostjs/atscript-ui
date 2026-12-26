<script setup lang="ts">
import type { FormFieldDef } from "@atscript/ui";
import { AsFieldScope, useAsArray, useAsField, useAsFocusFirstAfter } from "../../index";
import OwnField from "./OwnField.vue";

const props = defineProps<{ field: FormFieldDef; index?: number }>();
const { title, hidden, error, position, singularLabel, path, isDirty } = useAsField(
  () => props.field,
);
const list = useAsArray(() => props.field, { position });
const { itemKeys, canAdd, canRemove } = list;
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
    <AsFieldScope :position="position">
      <div v-for="(key, at) in itemKeys" :key="key">
        <OwnField :field="list.getItemField(at, singularLabel)" :index="at" />
        <button type="button" class="remove" :disabled="!canRemove" @click="list.removeItem(at)">
          Remove
        </button>
      </div>
    </AsFieldScope>
    <button
      type="button"
      class="add"
      :disabled="!canAdd"
      @click="focus.runAndFocusNew(() => list.addItem())"
    >
      Add {{ singularLabel }}
    </button>
    <em v-if="error" role="alert">{{ error }}</em>
  </fieldset>
</template>
