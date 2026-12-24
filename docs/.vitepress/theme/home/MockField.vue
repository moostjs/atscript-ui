<script setup lang="ts">
/** A field of a form as the default theme shows it, for the drawings of the home page. */
defineProps<{
  label: string;
  value?: string;
  placeholder?: string;
  required?: boolean;
  prefix?: string;
  icon?: "down" | "close" | "date";
  number?: boolean;
  readonly?: boolean;
  focus?: boolean;
  error?: string;
}>();
</script>

<template>
  <div class="ui-field">
    <span class="ui-label">{{ label }}<i v-if="required">*</i></span>
    <span :class="['ui-input', { number, readonly, focus, error }]">
      <em v-if="prefix">{{ prefix }}</em>
      <span :class="{ 'ui-muted': !value }">{{ value ?? placeholder }}</span>
      <i v-if="icon" :class="['ui-icon', icon]"></i>
    </span>
    <span v-if="error" class="ui-error">{{ error }}</span>
    <slot />
  </div>
</template>
