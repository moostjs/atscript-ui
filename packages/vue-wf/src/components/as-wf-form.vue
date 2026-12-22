<script setup lang="ts">
import { nextTick, ref, toRaw, watch, type Component } from "vue";
import { focusFirstButton } from "../focus-first-button";
import { useWfForm } from "../use-wf-form";
import type { UseWfFormOptions, WfFormError } from "../use-wf-form";
import { AsForm, useAsBusyFocus, type TAsTypeComponents } from "@atscript/vue-form";
import { useAsTexts } from "@atscript/vue-form/locale";
import type { FormDef, ClientFactory } from "@atscript/ui";
import type { TFormState } from "@atscript/vue-form";
import type { WfActionRequest } from "@atscript/moost-wf";
import AsWfFinish from "./defaults/as-wf-finish.vue";

interface AsWfFormProps extends UseWfFormOptions {
  /** Type-to-component map for AsForm rendering */
  types: TAsTypeComponents;
  /** First validation strategy passed to AsForm */
  firstValidation?: TFormState["firstValidation"];
  /** Custom components map passed to AsForm */
  components?: Record<string, Component>;
  /** Per-form client factory override (FK value-help). Forwarded to AsForm. */
  clientFactory?: ClientFactory;
  /** Forwarded to `<AsForm>`. Suppress the root field's title (e.g. when a chrome already shows the form label). */
  hideRootTitle?: boolean;
  /** Forwarded to `<AsForm>`. Start the form's sections (collapsible objects and arrays) open. */
  defaultOpenSections?: boolean;
  /** Forwarded to `<AsForm>`. Suppress the default submit button when the host owns the submit affordance. */
  hideSubmit?: boolean;
  /**
   * Consumer-provided navigation handler forwarded to `<AsWfFinish>`. Pairs
   * with `@atscript/db-client`'s `Client({ navigate })` option so one handler
   * covers both workflow redirects and DB navigate-actions.
   */
  navigate?: (url: string) => void | Promise<void>;
}

const props = withDefaults(defineProps<AsWfFormProps>(), {
  autoStart: true,
  tokenTransport: "body",
  tokenName: "wfs",
  wfidName: "wfid",
});

const emit = defineEmits<{
  (e: "finished", response: unknown): void;
  (e: "error", error: WfFormError): void;
  (e: "form", def: FormDef, context?: Record<string, unknown>): void;
  (e: "submit", data: unknown): void;
  (e: "loading", isLoading: boolean): void;
  (e: "dismiss"): void;
  (e: "action", action: WfActionRequest): void;
  /** The token the next request sends changed (`undefined`: none left) — never fires with cookie transport. */
  (e: "token", token: string | undefined): void;
}>();

// ── Composable ──────────────────────────────────────────────
const wf = useWfForm(props);
const { t } = useAsTexts();

// Focus in the step when a round-trip starts comes back when it ends — on a new
// step (a remounted `<AsForm>`), or a fresh form after "Start over", to its first
// field control.
const stepEl = ref<HTMLElement>();
const errorEl = ref<HTMLElement>();
useAsBusyFocus(
  () => stepEl.value ?? errorEl.value,
  () => wf.loading.value,
);

// The expired screen's button takes the focus the step (or the screen before it)
// dropped. Not at the automatic start: the page keeps its own starting point.
let shown = false;
watch(
  () => wf.expired.value,
  async (expired) => {
    if (!expired) return;
    const moves = shown || wf.formKey.value > 0;
    shown = true;
    if (!moves) return;
    await nextTick();
    focusFirstButton(errorEl.value);
  },
);

// ── Emit side-effects ───────────────────────────────────────
watch(
  () => wf.loading.value,
  (v) => emit("loading", v),
);
watch(
  () => wf.finished.value,
  (v) => {
    if (v) emit("finished", wf.response.value);
  },
);
watch(
  () => wf.error.value,
  (v) => {
    if (v) emit("error", v as WfFormError);
  },
);
watch([() => wf.formDef.value, () => wf.formContext.value], ([def, ctx]) => {
  if (def) emit("form", def, ctx);
});
watch(
  () => wf.token.value,
  (v) => emit("token", v),
);

// ── Event handlers ──────────────────────────────────────────
function onSubmit(data: unknown) {
  const raw = toRaw(data) as Record<string, unknown>;
  emit("submit", raw);
  wf.submit(raw);
}

/**
 * Fired by the host (`ref`, slot), routed as declared (`dispatchAction`, as the
 * form's `action` / `unsupported-action`): without data, a `withData` action
 * carries what the form's own button sends.
 */
function onAction(name: string, data?: unknown) {
  void wf.dispatchAction(name, data);
}

// Host-callable surface: a dialog host's `ref` can fire/gate actions and start over.
defineExpose({
  action: onAction,
  supportsAction: wf.supportsAction,
  expired: wf.expired,
  restart: wf.restart,
});
</script>

<template>
  <slot
    :form="{
      def: wf.formDef.value,
      formData: wf.formData.value,
      formContext: wf.formContext.value,
      errors: wf.errors.value,
      key: wf.formKey.value,
    }"
    :state="{
      loading: wf.loading.value,
      error: wf.error.value,
      expired: wf.expired.value,
      finished: wf.finished.value,
      response: wf.response.value,
    }"
    :actions="{
      start: wf.start,
      restart: wf.restart,
      submit: onSubmit,
      retry: wf.retry,
      action: onAction,
      supportsAction: wf.supportsAction,
    }"
  >
    <div v-if="wf.loading.value && !wf.formDef.value" class="as-wf-form-loading">
      <slot name="wf.loading">
        <div class="as-form-overlay">
          <span class="as-form-overlay-icon" aria-hidden="true" />
        </div>
      </slot>
    </div>

    <div v-else-if="wf.error.value && !wf.formDef.value" ref="errorEl">
      <slot
        name="wf.error"
        :error="wf.error.value"
        :retry="wf.retry"
        :expired="wf.expired.value"
        :restart="wf.restart"
      >
        <template v-if="wf.expired.value">
          <div role="alert" class="as-wf-form-error">
            {{ (wf.error.value as { message?: string }).message ?? t("UI_ERROR") }}
          </div>
          <div class="as-wf-finish-actions">
            <button type="button" class="as-wf-finish-primary" @click="wf.restart()">
              {{ t("UI_WF_START_OVER") }}
            </button>
          </div>
        </template>
        <div v-else>{{ (wf.error.value as any)?.message ?? t("UI_ERROR") }}</div>
      </slot>
    </div>

    <div v-else-if="wf.finished.value">
      <slot name="wf.finished" :response="wf.response.value" :payload="wf.finishedPayload.value">
        <!--
          Per `feedback_vue_empty_slot`: a `<template #x>` registered on a child
          short-circuits the child's default fallback even when its content is
          empty. So we only forward slot names that the AsWfForm consumer
          actually provided — otherwise AsWfFinish's defaults render.
        -->
        <AsWfFinish
          :payload="wf.finishedPayload.value"
          :navigate="navigate"
          @dismiss="() => emit('dismiss')"
          @action="(a) => emit('action', a)"
        >
          <template v-if="$slots['wf.finish.message']" #message="scope">
            <slot name="wf.finish.message" v-bind="scope" />
          </template>
          <template v-if="$slots['wf.finish.countdown']" #countdown="scope">
            <slot name="wf.finish.countdown" v-bind="scope" />
          </template>
          <template v-if="$slots['wf.finish.skip']" #skip="scope">
            <slot name="wf.finish.skip" v-bind="scope" />
          </template>
          <template v-if="$slots['wf.finish.primary']" #primary="scope">
            <slot name="wf.finish.primary" v-bind="scope" />
          </template>
          <template v-if="$slots['wf.finish.option']" #option="scope">
            <slot name="wf.finish.option" v-bind="scope" />
          </template>
        </AsWfFinish>
      </slot>
    </div>

    <div v-else-if="wf.formDef.value && wf.formData.value" ref="stepEl">
      <slot
        v-if="wf.error.value"
        name="wf.error"
        :error="wf.error.value"
        :retry="wf.retry"
        :expired="false"
        :restart="wf.restart"
      >
        <div role="alert" class="as-wf-form-error">
          {{ (wf.error.value as { message?: string })?.message ?? t("UI_ERROR") }}
        </div>
      </slot>
      <AsForm
        :key="wf.formKey.value"
        :def="wf.formDef.value"
        :form-data="wf.formData.value"
        :types="types"
        :errors="wf.errors.value"
        :form-context="wf.formContext.value"
        :first-validation="firstValidation"
        :components="components"
        :client-factory="clientFactory"
        :hide-root-title="hideRootTitle"
        :default-open-sections="defaultOpenSections"
        :hide-submit="hideSubmit"
        :loading="wf.loading.value"
        @submit="onSubmit"
        @action="wf.dispatchAction"
        @unsupported-action="wf.dispatchAction"
      >
        <template v-if="$slots['form.header']" #form.header="slotProps">
          <slot name="form.header" v-bind="slotProps" />
        </template>
        <template v-if="$slots['form.before']" #form.before="slotProps">
          <slot name="form.before" v-bind="slotProps" />
        </template>
        <template v-if="$slots['form.after']" #form.after="slotProps">
          <slot name="form.after" v-bind="slotProps" />
        </template>
        <template v-if="$slots['form.error']" #form.error="slotProps">
          <slot name="form.error" v-bind="slotProps" />
        </template>
        <template v-if="$slots['form.submit']" #form.submit="slotProps">
          <slot name="form.submit" v-bind="slotProps" />
        </template>
        <template v-if="$slots['form.footer']" #form.footer="slotProps">
          <slot name="form.footer" v-bind="slotProps" />
        </template>
        <template v-if="$slots['form.loading']" #form.loading="slotProps">
          <slot name="form.loading" v-bind="slotProps" />
        </template>
      </AsForm>
    </div>
  </slot>
</template>
