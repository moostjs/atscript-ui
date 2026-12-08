<script setup lang="ts">
import { AsForm, createAsFormDef, createDefaultTypes } from "@atscript/vue-form";
import { BenchForm, SEED_PROJECTS } from "../form-type";

// Same wiring as the demo's form pages: `createAsFormDef(type)` gives the
// definition and the `{ value }` data container, `createDefaultTypes()` the
// field components.
const { def, formData } = createAsFormDef(BenchForm);
(formData.value as Record<string, unknown>).projects = structuredClone(SEED_PROJECTS);
const types = createDefaultTypes();
</script>

<template>
  <div class="bench-page layer-1">
    <div class="max-w-2xl mx-auto p-$l flex flex-col gap-$l">
      <AsForm
        data-testid="bench-form"
        :def="def"
        :form-data="formData"
        :types="types"
        hide-root-title
        first-validation="on-submit"
      />
    </div>
  </div>
</template>
