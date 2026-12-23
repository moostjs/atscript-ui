<script setup lang="ts">
import { computed } from "vue";
import { AsFieldShell, type TAsComponentProps } from "@atscript/vue-form";
import { useAsTexts } from "@atscript/vue-form/locale";
import { evaluatePasswordPolicies } from "../rules";
import type { AsPasswordRulesPolicy } from "../types";
import { shellProps } from "../shell-props";

const props = defineProps<
  TAsComponentProps & {
    policies?: AsPasswordRulesPolicy[];
    password?: string;
  }
>();

// A rule's trailing `t` speaks the app's language (`provideAsLocale`).
const { t } = useAsTexts();
const evaluated = computed(() => evaluatePasswordPolicies(props.policies, props.password, t));
</script>

<template>
  <AsFieldShell
    v-if="evaluated.length > 0"
    v-bind="shellProps($props)"
    :chromeless="true"
    field-class="as-password-rules"
  >
    <div class="as-password-rules-list">
      <div
        v-for="(policy, index) in evaluated"
        :key="index"
        class="as-password-rules-row"
        :data-passed="policy.passed ? 'true' : 'false'"
      >
        <span class="as-password-rules-icon" aria-hidden="true" />
        <span class="as-password-rules-text">{{ policy.description }}</span>
      </div>
    </div>
  </AsFieldShell>
</template>
