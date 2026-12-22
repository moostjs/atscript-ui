<script setup lang="ts">
import { onMounted, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import { AsWfForm } from "@atscript/vue-wf";
import { createDemoTypes } from "../types/demo-types";
import { useMe } from "../api/use-me";
import { sharedFetch } from "../api/fetch";

const route = useRoute();
const router = useRouter();
const types = createDemoTypes();
const { refresh } = useMe();

// The emailed link token. The server may renew it mid-run (the link then stops
// working), and the renewed one carries the invitee's set password:
// `persist-token` keeps the run's token in this tab's sessionStorage (a reload
// resumes; the address and the history never see it) and fires `@link-used`
// once the server has answered the link, to drop it from the address.
const link =
  typeof route.params.token === "string" && route.params.token ? route.params.token : undefined;
function dropLink() {
  if (route.params.token) void router.replace({ name: "invite-accept" });
}

// An explicit key, so the page can tell whether this tab has a run to resume:
// `/invite` with neither a link nor a saved run has nothing to accept (and must
// not start an anonymous run). Storage is read after mount — the server has none.
const RUN_KEY = "wf:invite-accept";
const hasRun = ref<boolean | undefined>(link ? true : undefined);
onMounted(() => {
  if (hasRun.value !== undefined) return;
  try {
    hasRun.value = sessionStorage.getItem(RUN_KEY) !== null;
  } catch {
    hasRun.value = false;
  }
});

// Replace, so Back doesn't return to the invite page.
async function onFinished() {
  await refresh();
  void router.replace("/");
}
function onError(e: { status?: number; message?: string }) {
  if (e?.status === 410) {
    alert("Invite link has expired. Ask an admin for a new one.");
  }
}
</script>

<template>
  <div class="min-h-screen grid place-items-center layer-1">
    <div class="flex flex-col gap-$s min-w-[360px] p-$l layer-0 border-1 rounded-r2 shadow-popup">
      <div class="flex flex-col items-center gap-$xs mb-$s">
        <img src="/logo.svg" alt="AtShop" class="w-12 h-12" />
        <h1 class="text-lg font-700 m-0">Accept invitation</h1>
        <p
          class="scope-grey font-mono text-callout font-600 tracking-[0.14em] uppercase text-current/60 m-0"
        >
          atscript-ui demo
        </p>
      </div>
      <p v-if="hasRun === false" class="p-4 text-sm opacity-60 m-0">
        No invitation to accept here. Open the link from your invitation email.
      </p>
      <AsWfForm
        v-else-if="hasRun"
        path="/api/wf"
        name="api/users/invite"
        :initial-token="link"
        persist-token="session"
        :persist-token-key="RUN_KEY"
        :types="types"
        :fetch="sharedFetch"
        first-validation="on-submit"
        @link-used="dropLink"
        @finished="onFinished"
        @error="onError"
      >
        <template #wf.loading>
          <div class="p-4 text-sm opacity-60">Loading invite…</div>
        </template>
        <!-- No way to start over from here: without its link there is no invitation. -->
        <template #wf.error="{ error, retry, expired }">
          <div class="p-4 text-red-600 text-sm" role="alert">
            <p>{{ (error as any)?.message ?? "Error" }}</p>
            <button v-if="!expired" class="mt-2 underline" @click="retry">Retry</button>
          </div>
        </template>
        <template #form.submit="{ disabled, loading, text }">
          <button
            type="submit"
            :disabled="disabled || loading"
            class="c8-filled scope-primary h-fingertip-m px-$m rounded-base font-600 disabled:opacity-50"
          >
            {{ loading ? "Accepting…" : (text ?? "Accept & sign in") }}
          </button>
        </template>
      </AsWfForm>
    </div>
  </div>
</template>
