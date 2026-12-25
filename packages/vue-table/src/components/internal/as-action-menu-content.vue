<script setup lang="ts">
import { computed, useId, useSlots } from "vue";
import { DropdownMenuContent, DropdownMenuSeparator, injectDropdownMenuRootContext } from "reka-ui";
import { actionMenuItems } from "@atscript/ui-core/table";
import { useTableContext } from "../../composables/use-table-state";
import AsActionMenuItem from "./as-action-menu-item.vue";
import type { TVueTableActionInfo } from "../../types";

const props = defineProps<{
  /** Empty groups are dropped — separators only land between rendered groups. */
  groups: TVueTableActionInfo[][];
  /** Action rendered with `data-default` (and the level's default-styling). */
  defaultMarker?: TVueTableActionInfo;
  /** Class prefix shared with the consumer (`as-row-actions` / `as-table-actions`). */
  prefix: string;
  /**
   * Per-action resolved navigate href (`state.actions.href`). `undefined` keeps the classic menu
   * item + `select` path; a string turns navigate items into real anchors / new-tab-able prompts.
   */
  hrefFor: (action: TVueTableActionInfo) => string | undefined;
  /** The button the menu belongs to, when that is no `DropdownMenuTrigger`. */
  button?: HTMLElement;
}>();

if (props.button) {
  const root = injectDropdownMenuRootContext();
  root.triggerElement.value = props.button;
  root.triggerId = props.button.id ||= useId();
}

const emit = defineEmits<{
  (e: "select", action: TVueTableActionInfo, event: KeyboardEvent | MouseEvent): void;
  /** Mod/middle-click on a promptText navigate item — confirm → `window.open`. */
  (e: "newtab", action: TVueTableActionInfo): void;
}>();

/** The menu goes away, so its button has the focus: what the action opens gives it back to that. */
function focusButton() {
  const menu = document.activeElement?.closest("[role=menu]");
  const button = document.getElementById(menu?.getAttribute("aria-labelledby") ?? "");
  button?.focus({ preventScroll: true });
}

function onSelect(action: TVueTableActionInfo, event: Event) {
  focusButton();
  emit("select", action, event as KeyboardEvent | MouseEvent);
}

const slots = useSlots();
const { state } = useTableContext();
const visibleGroups = computed(() => actionMenuItems(state, props.groups, props.hrefFor));
</script>

<template>
  <DropdownMenuContent :class="`${prefix}-menu`" :side-offset="4" align="end" :reference="button">
    <template v-for="(group, gIdx) in visibleGroups" :key="gIdx">
      <DropdownMenuSeparator v-if="gIdx > 0" :class="`${prefix}-menu-separator`" />
      <AsActionMenuItem
        v-for="({ action, href }, aIdx) in group"
        :key="`${gIdx}-${action.name}-${aIdx}`"
        :action="action"
        :prefix="prefix"
        :default="action === defaultMarker"
        :href="href"
        @select="onSelect(action, $event)"
        @newtab="$emit('newtab', action)"
      >
        <template v-if="slots['menu-item']" #default="slotProps">
          <slot name="menu-item" :action="slotProps.action" />
        </template>
      </AsActionMenuItem>
    </template>
  </DropdownMenuContent>
</template>
