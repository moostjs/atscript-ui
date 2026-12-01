<script setup lang="ts">
import { AsForm, createDefaultTypes, createAsFormDef } from "@atscript/vue-form";
import { OptionalFieldsForm } from "./schemas/optional-fields.as";
import DarkToggle from "./_dark-toggle.vue";
import { useRoute } from "vue-router";

const { def, formData } = createAsFormDef(OptionalFieldsForm);
const types = createDefaultTypes();
// The page shows the tri-state ("technical"); `?mode=business` shows the same form with
// plain inputs (the default since 0.1.205).
const optionalMode = useRoute().query.mode === "business" ? "business" : "technical";

function onSubmit(data: unknown) {
  console.log("OptionalFieldsForm submitted:", data);
}
</script>

<template>
  <div class="min-h-screen layer-1">
    <div class="max-w-2xl mx-auto p-$l flex flex-col gap-$l">
      <header class="flex flex-col gap-$xs">
        <div class="flex items-center justify-between gap-$s">
          <p
            class="font-mono text-callout font-600 tracking-[0.14em] uppercase text-current/60 m-0"
          >
            atscript-ui · forms demo
          </p>
          <DarkToggle />
        </div>
        <h1 class="text-h3 m-0">Optional Fields</h1>
        <p class="text-callout text-current-muted m-0 mt-$xxs">
          Every supported field type, all marked optional. Toggle each on/off to verify the enable →
          edit → clear flow.
        </p>
        <RouterLink
          to="/forms-demo"
          class="text-callout text-current/60 underline mt-$xs self-start"
        >
          ← back to forms hub
        </RouterLink>
      </header>

      <AsForm
        :def="def"
        :form-data="formData"
        :types="types"
        :optional-mode="optionalMode"
        hide-root-title
        first-validation="on-submit"
        data-testid="optional-fields-form"
        @submit="onSubmit"
      >
      </AsForm>

      <details class="mt-$l layer-0 border-1 rounded-r2 p-$m text-callout">
        <summary class="cursor-pointer font-600 text-current-muted">Form data preview</summary>
        <pre class="mt-$s overflow-auto text-callout" data-testid="optional-fields-preview">{{
          JSON.stringify(formData, null, 2)
        }}</pre>
      </details>
    </div>
  </div>
</template>
