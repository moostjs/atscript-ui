<script setup lang="ts">
import { computed, onScopeDispose } from "vue";
import {
  AsFieldShell,
  useAsField,
  useAsModelTexts,
  type TAsComponentProps,
} from "@atscript/vue-form";
import { fieldText, META_LABEL } from "@atscript/ui";
import {
  consentRow,
  consentRule,
  parseConsentText,
  toggleConsent,
  type ConsentSegment,
} from "@atscript/ui-core/aooth";
import { createGroupUse } from "@atscript/ui-core/form";
import type { AsConsentArrayItem } from "../types";
import { shellProps } from "../shell-props";

const props = defineProps<
  TAsComponentProps<string[]> & {
    pendingConsents?: AsConsentArrayItem[];
  }
>();

const consents = computed<AsConsentArrayItem[]>(() => props.pendingConsents ?? []);

// AsField always supplies `props.label` (fallback to the field's prop name),
// which produces a redundant "Consents" header above the checkbox group.
// Only render a label when the consumer explicitly sets `@meta.label` on
// the field — each checkbox already carries its own text.
const modelT = useAsModelTexts();
const explicitLabel = computed<string | undefined>(() => {
  const prop = props.field?.prop;
  if (!prop) return undefined;
  const meta = fieldText(prop, META_LABEL, modelT());
  return typeof meta === "string" ? meta : undefined;
});

// Register an additional field-state entry alongside the one AsField
// already created. `formState.register` is keyed by Symbol, so two
// registrations under the same path coexist; a submit runs this rule beside
// the form's validator and is refused while it fails. The gating (touched /
// blur / freshFields / firstSubmitHappened) is shared via the injected
// formState — no local touched ref needed.
const { error: localError, onBlur: onRuleBlur } = useAsField<string[]>({
  getValue: () => props.model.value ?? [],
  setValue: (v) => {
    props.model.value = v;
  },
  // The first missing required consent words the field's error; every miss
  // still shows under its own row below.
  rules: [consentRule(consents)],
  path: () => props.path,
});

// The checkboxes are one field: it is left once, with the last of them.
const group = createGroupUse(() => {
  onRuleBlur();
  props.onBlur();
});
onScopeDispose(group.start());

// `localError.value` is the single source of truth for "validation has
// fired against this field". It captures live rule output, submit-time
// validation, AND externally-pushed errors (e.g. backend errors set via
// `setErrors` propagate to every registration at the path). When it
// goes non-empty, per-item rows surface their tailored required
// messages; the shell footer is intentionally suppressed (see
// `:error="undefined"` on AsFieldShell) so the per-item rendering is
// the only error surface.
const showRequiredErrors = computed(() => !!localError.value);

// The shell's error row is suppressed, so a row points at its own message instead.
const rows = computed(() =>
  consents.value.map((item) => ({
    item,
    ...consentRow(item, {
      value: props.model.value,
      inputId: props.inputId,
      showErrors: showRequiredErrors.value,
      describedBy: props.error ? undefined : props.ariaDescribedBy,
    }),
  })),
);

function onChange(id: string, ev: Event) {
  const current = props.model.value ?? [];
  const next = toggleConsent(current, id, (ev.target as HTMLInputElement).checked);
  if (next !== current) props.model.value = next;
}

// Parse once per consent list change instead of on every render — a
// keystroke that flips a checkbox shouldn't re-run regex over every
// item's text. Keyed by item id so the v-for keeps stable segment
// arrays across re-renders.
const consentSegments = computed(() => {
  const map = new Map<string, ConsentSegment[]>();
  for (const item of consents.value) {
    map.set(item.id, parseConsentText(item.text));
  }
  return map;
});
</script>

<template>
  <!--
    `:error="undefined"` suppresses the shell's footer error row. The
    backend / submit error string would otherwise render here AND under
    each missing-required item (per-item rendering is the canonical
    display, see `rows`) — that's the duplication we deliberately
    avoid. Must override `v-bind="shellProps($props)".error`; the explicit binding
    wins via `mergeProps` semantics.

    `:class="{ error: showRequiredErrors }"` still paints the wrapper
    error chrome so the group reads as errored even with no shell
    footer.
  -->
  <AsFieldShell
    v-if="consents.length > 0"
    v-bind="shellProps($props)"
    :label="explicitLabel"
    :error="undefined"
    :class="{ error: showRequiredErrors }"
    field-class="as-consent-array"
  >
    <template #default>
      <div
        class="as-consent-array-group"
        @focus.capture="group.onFocusin"
        @blur.capture="group.onFocusout"
        @mousedown="group.onMousedown"
        @change="group.onChange"
      >
        <div v-for="row in rows" :key="row.item.id" class="as-consent-array-item">
          <label :for="row.inputId" class="as-consent-array-row">
            <input
              :id="row.inputId"
              type="checkbox"
              :checked="row.checked"
              :name="name"
              :disabled="disabled || readonly"
              :aria-required="row.item.required ? 'true' : undefined"
              :aria-invalid="!!row.error || undefined"
              :aria-describedby="row.describedBy"
              @change="(e) => onChange(row.item.id, e)"
            />
            <span class="as-consent-array-text" :class="{ required: !!row.item.required }">
              <template v-for="(seg, segIdx) in consentSegments.get(row.item.id)" :key="segIdx">
                <a
                  v-if="seg.kind === 'link'"
                  :href="seg.href"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="as-consent-array-link"
                  @click.stop
                  >{{ seg.label }}</a
                >
                <template v-else>{{ seg.value }}</template>
              </template>
            </span>
          </label>
          <div v-if="row.error" :id="row.errorId" class="as-error-slot" role="alert">
            {{ row.error }}
          </div>
        </div>
      </div>
    </template>
  </AsFieldShell>
</template>
