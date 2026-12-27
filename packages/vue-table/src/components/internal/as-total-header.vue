<script setup lang="ts">
import { useId } from "vue";
import { DropdownMenuSeparator } from "reka-ui";
import type { TotalHeader } from "@atscript/ui-core/table";
import { useAsTexts } from "@atscript/vue-form/locale";
import type { AsGroupingLists } from "../../composables/use-as-grouping";
import type { UseTableGroupsReturn } from "../../composables/use-table-groups";
import AsChoiceItems from "./as-choice-items.vue";
import AsGroupingMenuItem from "./as-grouping-menu-item.vue";
import AsThMenu from "./as-th-menu.vue";
import AsTotalLabel from "./as-total-label.vue";

/** The header of a total: the order of the groups by it, its function, its place, "Remove". */
const props = defineProps<{
  total: TotalHeader;
  totals: AsGroupingLists["totals"];
  groups: Omit<UseTableGroupsReturn, "rows">;
  /** The step of a total to the left; the other way round on a page from right to left. */
  stepLeft: () => -1 | 1;
}>();
const emit = defineEmits<{
  /** This header is gone or has a new one beside it: that takes the focus, or opens its menu. */
  go: [id: string | null, isOpen?: boolean];
}>();
const { t } = useAsTexts();
const reasonId = useId();

function sides() {
  const { canMoveUp, canMoveDown } = props.total;
  const left = props.stepLeft();
  const side = (by: -1 | 1) => ({ by, isEnd: by < 0 ? !canMoveUp : !canMoveDown });
  return [
    { ...side(left), text: "UI_GROUP_MOVE_LEFT", icon: "i-as-chevron-left" },
    { ...side(left < 0 ? 1 : -1), text: "UI_GROUP_MOVE_RIGHT", icon: "i-as-chevron-right" },
  ];
}
</script>

<template>
  <AsThMenu :label="total.text" :direction="total.direction" is-total>
    <template #label><AsTotalLabel :total="total" /></template>
    <template #default="{ instead }">
      <div class="as-grouping-menu-title">
        {{ total.label
        }}<template v-if="total.fnName"
          >{{ " " }}<span class="as-th-label-fn">{{ total.fnName }}</span></template
        >
      </div>
      <!-- Without groups there is nothing to sort. -->
      <template v-if="groups.depth.value > 0">
        <AsGroupingMenuItem
          :label="t('UI_GROUP_LARGEST_FIRST')"
          :checked="total.direction === 'desc'"
          :disabled="!!total.reason"
          :reason="total.reason"
          :reason-id="reasonId"
          @select="groups.sortBy(total.total, 'desc')"
        />
        <AsGroupingMenuItem
          :label="t('UI_GROUP_SMALLEST_FIRST')"
          :checked="total.direction === 'asc'"
          :disabled="!!total.reason"
          :aria-describedby="total.reason ? reasonId : undefined"
          @select="groups.sortBy(total.total, 'asc')"
        />
        <DropdownMenuSeparator class="as-column-menu-separator" />
      </template>
      <template v-if="total.fns.length > 1">
        <AsChoiceItems
          :choices="total.fns"
          :chosen="total.total.fn"
          @select="totals.setFn(total.id, $event)"
        />
        <AsGroupingMenuItem
          v-if="total.canAddAnother"
          :label="t('UI_GROUP_ANOTHER_COLUMN')"
          icon="i-as-plus"
          @select="instead(() => emit('go', totals.addAnother(total.id), true))"
        />
        <DropdownMenuSeparator class="as-column-menu-separator" />
      </template>
      <template v-if="total.canMoveUp || total.canMoveDown">
        <AsGroupingMenuItem
          v-for="{ by, isEnd, text, icon } of sides()"
          :key="text"
          :label="t(text)"
          :icon="icon"
          :disabled="isEnd"
          stay
          @select="totals.move(total.id, by)"
        />
        <DropdownMenuSeparator class="as-column-menu-separator" />
      </template>
      <AsGroupingMenuItem
        :label="t('UI_REMOVE')"
        icon="i-as-close"
        @select="instead(() => emit('go', totals.remove(total.id)))"
      />
    </template>
  </AsThMenu>
</template>
