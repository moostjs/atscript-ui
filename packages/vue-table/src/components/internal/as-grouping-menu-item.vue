<script setup lang="ts">
import { DropdownMenuItem } from "reka-ui";

/**
 * An item of `<AsGroupingMenu>`. One that is not available can still be reached with the arrow keys,
 * so that a screen reader says it and why; a press does nothing then.
 */
const props = withDefaults(
  defineProps<{
    label: string;
    /** Belongs to the label, in a second colour: the period of a field. */
    detail?: string;
    /** Such as `i-as-close`. */
    icon?: string;
    /** One of several to choose from: whether it is the chosen one. */
    checked?: boolean;
    disabled?: boolean;
    /** Why it is not available: a few words beside it. */
    note?: string;
    /** The same as a sentence below it. */
    reason?: string;
    reasonId?: string;
    /** The menu stays open after a press. */
    stay?: boolean;
  }>(),
  { checked: undefined },
);
const emit = defineEmits<{ select: [] }>();

function onSelect(event: Event) {
  if (props.disabled || props.stay) event.preventDefault();
  if (!props.disabled) emit("select");
}
</script>

<template>
  <!-- `as-child`: reka's own element would take away the `aria-disabled`. -->
  <DropdownMenuItem as-child @select="onSelect">
    <div
      class="as-column-menu-item"
      :role="checked === undefined ? 'menuitem' : 'menuitemradio'"
      :aria-checked="checked"
      :aria-disabled="disabled || undefined"
    >
      <span
        v-if="checked !== undefined"
        class="as-column-menu-item-check i-as-check"
        aria-hidden="true"
      />
      <span v-else class="as-column-menu-item-icon" :class="icon" aria-hidden="true" />
      <span class="as-column-menu-item-label"
        >{{ label }}<span v-if="detail" class="as-column-menu-item-detail">&nbsp;{{ detail }}</span
        ><span v-if="reason" :id="reasonId" class="as-column-menu-item-reason">{{
          reason
        }}</span></span
      >
      <span v-if="note" class="as-column-menu-item-note">{{ note }}</span>
    </div>
  </DropdownMenuItem>
</template>
