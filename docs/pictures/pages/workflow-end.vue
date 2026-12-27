<script setup lang="ts">
import { createDefaultTypes } from "@atscript/vue-form";
import { AsWfForm } from "@atscript/vue-wf";

/** The end of a workflow: `answer` is what the server says in place of a next form. */
const { answer } = defineProps<{ answer: object }>();

const types = createDefaultTypes();
// A countdown stands still, and its end does not come.
const { setTimeout } = window;
window.setInterval = (() => 0) as unknown as typeof window.setInterval;
window.setTimeout = ((run: () => void, wait?: number) =>
  wait === 4000 ? 0 : setTimeout(run, wait)) as unknown as typeof window.setTimeout;
const fetch = async () => Response.json(answer, { status: 201 });
</script>

<template>
  <main class="shop-page">
    <AsWfForm path="/api/wf" name="orders/checkout" :types="types" :fetch="fetch" />
  </main>
</template>
