<script setup lang="ts">
import { AsCollapsible, type TAsComponentProps } from "@atscript/vue-form";

/** A section with something in each part of its header. */
const props = defineProps<TAsComponentProps<{ id: string; code: string }[]>>();
</script>

<template>
  <AsCollapsible
    :level="level ?? 1"
    :path="path"
    :title="title"
    :description="description"
    default-open
  >
    <template #title-extras
      ><span class="shop-extra">{{ props.model.value?.length }}</span></template
    >
    <template #badges><span class="as-status-badge scope-good">On the way</span></template>
    <template #actions>
      <button type="button" class="shop-btn">Print labels</button>
    </template>
    <template #body>
      <ul class="shop-list">
        <li v-for="parcel in props.model.value" :key="parcel.id">{{ parcel.code }}</li>
      </ul>
    </template>
  </AsCollapsible>
</template>
