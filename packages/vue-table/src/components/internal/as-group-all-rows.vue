<script setup lang="ts">
import { computed } from "vue";
import { allRowsText, type AllRowsRow, type GroupWay } from "@atscript/ui-core/table";
import { useAsTexts } from "@atscript/vue-form/locale";

/** The line below the first rows of a group: to all of them, or that there are none. */
const props = defineProps<{ row: AllRowsRow; way: GroupWay }>();
const emit = defineEmits<{ (e: "open"): void; (e: "follow", event: MouseEvent): void }>();

const { t, locale } = useAsTexts();
const text = computed(() => allRowsText(props.row, props.way.opens !== undefined, t, locale()));
</script>

<template>
  <div class="as-analytical-table-note">
    <span v-if="row.shown === 0 || !way.opens" class="as-analytical-table-note-text">{{
      text
    }}</span>
    <a
      v-else-if="way.opens === 'page'"
      class="as-analytical-table-note-btn"
      :href="way.link!.href"
      @click="emit('follow', $event)"
      >{{ text }}<span class="as-sr-only">{{ `, ${row.parents}` }}</span></a
    >
    <button
      v-else
      type="button"
      class="as-analytical-table-note-btn"
      :aria-haspopup="way.opens === 'dialog' ? 'dialog' : undefined"
      @click="emit('open')"
    >
      {{ text }}<span class="as-sr-only">{{ `, ${row.parents}` }}</span>
    </button>
  </div>
</template>
