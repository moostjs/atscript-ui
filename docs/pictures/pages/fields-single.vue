<script setup lang="ts">
import FormPage from "../FormPage.vue";
import { SingleValues } from "../shop/field-types.as";

const values = {
  contact: "Mila Verhoeven",
  parcels: 3,
  total: "1249.50",
  status: "open",
  due: "2026-08-28",
  pickUp: Date.UTC(2026, 7, 27, 9, 30),
  customerId: 101,
  giftWrap: true,
};
</script>

<template><FormPage :type="SingleValues" :values="values" /></template>
