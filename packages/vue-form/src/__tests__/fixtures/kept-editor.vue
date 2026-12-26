<!--
  An edit page that keeps unfinished work, as docs/forms/keep-unfinished.md shows it. Without an
  `id` it makes a new order.
-->
<script setup lang="ts">
import { type Client, type PatchOf, VersionMismatchError } from "@atscript/db-client";
import { deepClone } from "@atscript/ui";
import { createAsFormDef } from "@atscript/ui-core/form";
import { onBeforeUnmount, onMounted, ref, watch } from "vue";
import AsForm from "../../components/as-form.vue";
import type { AsFormExposed } from "../../components/types";
import { createDefaultTypes } from "../../composables/create-default-types";
import { KeptOrder } from "./kept-order.as";
import { forget, keep, readKept } from "./kept-work";

const props = defineProps<{ id?: number; client: Client<typeof KeptOrder> }>();
const emit = defineEmits<{ created: [] }>();

const KEY = `order:${props.id ?? "new"}`;
const types = createDefaultTypes();
const { def, formData } = createAsFormDef(
  KeptOrder,
  undefined,
  props.id ? { mode: "edit" } : undefined,
);
const form = ref<AsFormExposed<typeof formData>>();
const loading = ref(true);
const notice = ref("");
let base: Partial<KeptOrder> | undefined;

async function load() {
  const row = props.id ? await props.client.one(props.id) : undefined;
  if (props.id && !row) return;
  base = deepClone(row ?? formData.value) as Partial<KeptOrder>;
  const kept = readKept(KEY);
  if (kept) {
    formData.value = kept.data as KeptOrder;
    form.value!.rebase({ value: kept.base });
    notice.value = "You go on where you stopped.";
    if (row) merge(row as KeptOrder);
  } else if (row) formData.value = deepClone(row) as KeptOrder;
  loading.value = false;
}
onMounted(load);

function merge(row: KeptOrder) {
  const { conflicts } = form.value!.rebaseOnto({ value: row });
  base = row;
  if (conflicts.length) notice.value = `Changed by somebody else too: ${conflicts.join(", ")}`;
}

let timer: ReturnType<typeof setTimeout> | undefined;
watch(formData, () => {
  clearTimeout(timer);
  timer = setTimeout(store, 1000);
});
onBeforeUnmount(store);

function store() {
  clearTimeout(timer);
  if (!base || !form.value) return;
  if (form.value.isDirty) keep(KEY, { base, data: formData.value });
  else forget(KEY);
}

async function save(order: KeptOrder) {
  if (!props.id) {
    await props.client.insert(order);
    form.value!.rebase();
    store();
    emit("created");
    return;
  }
  const patch = form.value!.getPatch<PatchOf<typeof KeptOrder>>();
  const sent = deepClone(formData);
  try {
    await props.client.update({ id: props.id, ...patch });
    form.value!.rebase(sent);
    base = sent.value;
  } catch (error) {
    if (!(error instanceof VersionMismatchError)) throw error;
  }
  const fresh = await props.client.one(props.id);
  if (fresh) merge(fresh as KeptOrder);
  store();
}
</script>

<template>
  <p class="notice">{{ notice }}</p>
  <AsForm
    ref="form"
    :def="def"
    :form-data="formData"
    :types="types"
    :loading="loading"
    track-changes
    @submit="save"
  />
</template>
