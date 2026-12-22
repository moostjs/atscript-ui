<script setup lang="ts">
import { computed } from "vue";
import { DropdownMenuItem } from "reka-ui";
import { ariaDisabled, ariaLabelFor, isLinkTrigger } from "@atscript/ui-table";
import { createMenuItemGestures } from "@atscript/ui-core/table";
import { intentClass } from "../../composables/state/intent-class";
import type { TVueTableActionInfo } from "../../types";

const props = defineProps<{
  action: TVueTableActionInfo;
  /**
   * Class prefix shared by the consuming surface — e.g. `"as-row-actions"`
   * or `"as-table-actions"`. The atom composes `${prefix}-menu-item`,
   * `${prefix}-menu-item-icon`, `${prefix}-menu-item-label`,
   * `${prefix}-menu-item-reason`, and the intent variant
   * `${prefix}-intent-{intent}` against this prefix. Consumers
   * declare the runtime classes in their `.vue` file's safelist comment.
   */
  prefix: string;
  /** Marks this entry as the level's declared default action (`data-default`). */
  default?: boolean;
  /**
   * Resolved navigate href. When set and the action has no `promptText`, the
   * item renders as a real `<a href>` (`as="a"`): plain left click and
   * keyboard select route through `select` (SPA invoke path), while
   * modified/middle/right clicks reach the browser natively. With
   * `promptText`, the item stays a plain menu item and cmd/ctrl- or
   * middle-clicks emit `newtab` instead of selecting.
   */
  href?: string;
}>();

const emit = defineEmits<{
  (e: "select", event: Event): void;
  (e: "newtab"): void;
}>();

const asLink = computed(() => isLinkTrigger(props.action, props.href));

const { onPointerdown, onClick, onSelect, onAuxclick } = createMenuItemGestures({
  action: () => props.action,
  href: () => props.href,
  onSelect: (event) => emit("select", event),
  onNewTab: () => emit("newtab"),
});
</script>

<template>
  <!--
    `as-child` + our own element (not `:as`): reka's item binds its OWN
    `aria-disabled` (from its `disabled` prop, unused here) after the
    forwarded attrs, which would erase ours; on the as-child path the child's
    attributes win the merge.
  -->
  <DropdownMenuItem as-child @select="onSelect">
    <component
      :is="asLink ? 'a' : 'div'"
      :href="asLink ? href : undefined"
      :class="[`${prefix}-menu-item`, intentClass(prefix, action)]"
      :data-default="props.default || undefined"
      :aria-label="ariaLabelFor(action)"
      :aria-disabled="ariaDisabled(action)"
      @pointerdown="onPointerdown"
      @click="onClick"
      @auxclick="onAuxclick"
    >
      <slot :action="action">
        <span
          v-if="action.icon"
          :class="[`${prefix}-menu-item-icon`, action.icon]"
          aria-hidden="true"
        />
        <span :class="`${prefix}-menu-item-label`"
          >{{ action.label || action.name
          }}<span v-if="action.disabledReason" :class="`${prefix}-menu-item-reason`">{{
            action.disabledReason
          }}</span></span
        >
      </slot>
    </component>
  </DropdownMenuItem>
</template>
