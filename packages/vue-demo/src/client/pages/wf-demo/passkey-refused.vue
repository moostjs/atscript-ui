<script setup lang="ts">
// The server refuses every passkey and sends a new challenge with the same form.
// `AsPasskey` goes on through that: it counts what the autofill has answered.
import { AsWfForm } from "@atscript/vue-wf";
import { AsPasskey } from "@atscript/vue-aooth";
import { createDemoTypes } from "../../types/demo-types";
import { sharedFetch } from "../../api/fetch";

const types = createDemoTypes();
const components = { AsPasskey };
</script>

<template>
  <div class="min-h-screen p-$l">
    <div class="max-w-[520px] mx-auto flex flex-col gap-$m">
      <h1 class="text-lg font-700 m-0">Passkey the server refuses</h1>
      <p class="text-callout text-current/70 m-0">
        The server refuses each passkey and sends a new challenge. After three passkeys from the
        autofill, <code>AsPasskey</code> leaves it to the button.
      </p>
      <AsWfForm
        path="/api/wf"
        name="api/wf-demo/passkey-refused"
        :types="types"
        :components="components"
        :fetch="sharedFetch"
        first-validation="on-submit"
      />
    </div>
  </div>
</template>
