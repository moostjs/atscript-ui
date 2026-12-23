<script setup lang="ts">
import { createQrCode } from "@atscript/ui-core/aooth";
import { computed, onScopeDispose } from "vue";
import { AsFieldShell, type TAsComponentProps } from "@atscript/vue-form";
import { useAsTexts } from "@atscript/vue-form/locale";
import { shellProps } from "../shell-props";

const props = withDefaults(
  defineProps<
    TAsComponentProps<string | undefined> & {
      size?: number;
      errorCorrection?: "L" | "M" | "Q" | "H";
      manualSecret?: boolean;
    }
  >(),
  {
    size: 192,
    errorCorrection: "M",
    manualSecret: true,
  },
);

// Phantom fields (ui.paragraph + @ui.form.fn.value) deliver the resolved value
// via props.value; data-bound fields use model.value.
const uri = computed<string | undefined>(
  () => (props.value as string | undefined) ?? props.model?.value,
);

const { t } = useAsTexts();
const qrCode = createQrCode({
  uri: () => uri.value,
  size: () => props.size,
  errorCorrection: () => props.errorCorrection,
  // Optional peer dep — keeps qrcode out of the base bundle.
  load: () => import("qrcode"),
  t,
});
onScopeDispose(qrCode.start());
const { svg, secret, error } = qrCode;
</script>

<template>
  <AsFieldShell v-bind="shellProps($props)" field-class="as-qr-code" :error="error">
    <div v-if="uri" class="as-qr-code-stack">
      <div v-if="svg" class="as-qr-code-svg" v-html="svg" />
      <div v-if="manualSecret && secret" class="as-qr-code-secret">{{ secret }}</div>
    </div>
  </AsFieldShell>
</template>
