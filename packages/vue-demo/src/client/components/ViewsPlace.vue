<script setup lang="ts">
import { ref } from "vue";
import { moveBrowserPresets } from "@atscript/vue-table";
import { setViewsMoved } from "../domain/views-place";

// An app does this once, after the sign-in and before the first table. Here it is a button, and the
// table stays on the page: its `preset` has a `url` in the place of the `store` then.
const { user } = defineProps<{ user: string }>();
const moved = defineModel<boolean>("moved", { required: true });
const said = ref("");

async function move() {
  try {
    const result = await moveBrowserPresets({ to: "/api/db/_presets", app: "vuedemo", user });
    said.value = `${result.moved} moved, ${result.left.length} left`;
    if (result.left.length === 0) place(true);
  } catch (error) {
    said.value = (error as Error).message;
  }
}
function place(onServer: boolean) {
  setViewsMoved(onServer);
  moved.value = onServer;
}
function back() {
  said.value = "";
  place(false);
}
</script>

<template>
  <div class="flex flex-wrap items-center gap-$m mx-$l mb-$s text-callout">
    <span data-testid="views-place">
      {{ moved ? "Saved views: on the server." : "Saved views: in this browser alone." }}
    </span>
    <button v-if="moved" type="button" class="as-page-toolbar-btn" @click="back">
      Save in the browser again
    </button>
    <button v-else type="button" class="as-page-toolbar-btn" @click="move">
      Move views to the server
    </button>
    <span data-testid="moved-views" role="status">{{ said }}</span>
  </div>
</template>
