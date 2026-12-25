<script setup lang="ts">
import { onMounted, onUnmounted, ref } from "vue";
import type { WfActionRequest, WfFinished } from "@atscript/moost-wf";
import { createWfFinish, focusFirstButton } from "@atscript/ui-core/wf";
import { useAsTexts } from "@atscript/vue-form/locale";

const props = defineProps<{
  payload: WfFinished | null;
  /**
   * The answer itself (`response` of `useWfForm`). A run that waits elsewhere
   * has no payload: the screen then shows the answer's `message`, else that a
   * message was sent (`UI_WF_SENT`) or that it continues later (`UI_WF_WAITING`).
   */
  response?: unknown;
  /**
   * Your router, for a redirect to a path (`/home`), which it gets as the
   * server sent it. The browser loads a full address, also one of the app's own
   * host, and a path this fails for. Mirrors the `navigate` option on
   * `@atscript/db-client`'s `Client`.
   */
  navigate?: (url: string) => void | Promise<void>;
}>();

const emit = defineEmits<{
  (e: "dismiss"): void;
  /** Fired whenever an action runs — analytics hook. */
  (e: "action", action: WfActionRequest): void;
}>();

const { t } = useAsTexts();
const finish = createWfFinish({
  payload: () => props.payload,
  response: () => props.response,
  t,
  navigate: () => props.navigate,
  onAction: (action) => emit("action", action),
  onDismiss: () => emit("dismiss"),
});
const {
  next,
  message,
  totalSeconds,
  secondsRemaining,
  autoCancelled,
  skipScope,
  skipAuto,
  cancelAuto,
  manualPrimary,
  manualOptions,
  triggerButton,
  onKeydown,
} = finish;

// The primary button (else the first option) takes initial focus — unless
// something else holds it. Not `autofocus`: a browser honours that once per page.
const actionsEl = ref<HTMLElement>();

let stop: (() => void) | undefined;
onMounted(() => {
  stop = finish.start();
  focusFirstButton(actionsEl.value);
});
onUnmounted(() => stop?.());
</script>

<template>
  <span v-if="next?.trigger === 'immediate'" class="as-sr-only" aria-live="polite">{{
    t("UI_WF_REDIRECTING")
  }}</span>

  <div v-else class="as-wf-finish" @keydown="onKeydown">
    <slot v-if="message" name="message" :message="message">
      <div class="as-wf-finish-message" :data-level="message.level" role="status">
        {{ message.text }}
      </div>
    </slot>

    <template v-if="next?.trigger === 'auto' && !autoCancelled">
      <div v-if="skipScope" class="as-wf-finish-actions">
        <slot name="skip" :button="skipScope" :trigger="skipAuto">
          <button
            type="button"
            class="as-wf-finish-skip"
            :style="{ '--progress-duration': `${next.timeoutMs}ms` }"
            @click="skipAuto"
          >
            <span class="as-wf-finish-skip-fill" />
            <span class="as-wf-finish-skip-label">{{ skipScope.label }}</span>
          </button>
        </slot>
      </div>
      <slot
        name="countdown"
        :seconds-remaining="secondsRemaining"
        :total-seconds="totalSeconds"
        :skip="skipAuto"
        :cancel="cancelAuto"
      >
        <div class="as-wf-finish-countdown" aria-live="polite">
          {{ t("UI_WF_CONTINUING_IN", { seconds: secondsRemaining }) }}
        </div>
      </slot>
    </template>

    <template v-if="next?.trigger === 'manual'">
      <div ref="actionsEl" class="as-wf-finish-actions">
        <slot
          v-if="manualPrimary"
          name="primary"
          :button="manualPrimary"
          :trigger="() => triggerButton(manualPrimary!)"
        >
          <button type="button" class="as-wf-finish-primary" @click="triggerButton(manualPrimary!)">
            {{ manualPrimary.label }}
          </button>
        </slot>
        <template v-for="(btn, index) in manualOptions" :key="index">
          <slot name="option" :button="btn" :index="index" :trigger="() => triggerButton(btn)">
            <button type="button" class="as-wf-finish-option" @click="triggerButton(btn)">
              {{ btn.label }}
            </button>
          </slot>
        </template>
      </div>
    </template>
  </div>
</template>
