<script setup lang="ts">
import { ref } from "vue";
import { moveBrowserPresets } from "@atscript/vue-table";

// An app does this once after the sign-in. Here it is a button, to try it.
const { user } = defineProps<{ user: string }>();
const said = ref("");

async function move() {
  try {
    const { moved, left } = await moveBrowserPresets({
      to: "/api/db/_presets",
      app: "vuedemo",
      user,
    });
    said.value = `${moved} moved, ${left.length} left`;
  } catch (error) {
    said.value = (error as Error).message;
  }
}
</script>

<template>
  <div class="flex items-center gap-$m mx-$l mb-$s text-callout">
    <button type="button" class="as-page-toolbar-btn" @click="move">
      Move views to the server
    </button>
    <span data-testid="moved-views" role="status">{{ said }}</span>
  </div>
</template>
