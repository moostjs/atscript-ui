<script setup lang="ts">
import { computed } from "vue";
import { AsFieldShell, type TAsComponentProps } from "@atscript/vue-form";
import { useAsPasskey } from "../composables/use-as-passkey";
import { shellProps } from "../shell-props";
import type { AsPasskeyRequest } from "../types";

const props = defineProps<
  TAsComponentProps<string | undefined> & {
    /** What the server asks a passkey for. None: the field shows nothing. */
    request?: AsPasskeyRequest;
    /**
     * The browser also offers the passkeys in the autofill of the input with
     * `@ui.form.autocomplete 'username webauthn'`. For a form to sign in, which
     * then shows nothing here when the browser has no passkeys.
     */
    autofill?: boolean;
  }
>();

const emit = defineEmits<{
  (e: "action", name: string): void;
}>();

const { available, busy, locked, error, start } = useAsPasskey(props, (name) =>
  emit("action", name),
);

const messageId = computed(() => `${props.inputId}-passkey`);
const describedBy = computed(
  () =>
    [error.value && messageId.value, (props.error || props.hint) && props.errorId]
      .filter(Boolean)
      .join(" ") || undefined,
);
</script>

<template>
  <!--
    As `AsSsoProviders`: the button is the field's action, so the shell draws
    no link for it, and it says what it does, so there is no label. The shell's
    own error is the form's for this field; ours stands next to it, never in
    its place.
  -->
  <AsFieldShell
    v-if="available || error"
    v-bind="shellProps($props)"
    :chromeless="true"
    :form-action="undefined"
    field-class="as-passkey"
  >
    <div class="as-passkey-stack">
      <!-- Not `disabled` while busy: it would lose the focus to the page. -->
      <button
        v-if="available"
        :id="inputId"
        type="button"
        class="as-passkey-btn"
        :disabled="locked"
        :aria-disabled="busy || undefined"
        :aria-busy="busy"
        :aria-describedby="describedBy"
        @click="start"
      >
        <span
          class="as-passkey-icon"
          :class="busy ? 'i-as-loading' : 'i-as-passkey'"
          aria-hidden="true"
        />
        <span>{{ formAction?.label ?? label }}</span>
      </button>
      <div
        v-if="error"
        :id="messageId"
        :class="available ? 'as-passkey-error' : 'as-passkey-note'"
        :role="available ? 'alert' : undefined"
      >
        {{ error }}
      </div>
    </div>
  </AsFieldShell>
</template>
