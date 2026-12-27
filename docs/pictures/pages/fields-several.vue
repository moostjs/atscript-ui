<script setup lang="ts">
import FormPage from "../FormPage.vue";
import { SeveralValues } from "../shop/field-types.as";

const values = {
  shipping: ["road", "rail"],
  copyTo: ["office@example.com"],
  address: { street: "Elm Row 12", city: "Hamburg" },
  payment: { kind: "invoice", vat: "DE123456789" },
  parcel: [30, 20, 10],
};
</script>

<template><FormPage :type="SeveralValues" :values="values" /></template>
