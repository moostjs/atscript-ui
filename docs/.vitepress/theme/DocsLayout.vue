<script setup lang="ts">
import DefaultTheme from "vitepress/theme";
import { useFrameworkOfPage } from "./framework";
import FrameworkSwitch from "./FrameworkSwitch.vue";

const { Layout } = DefaultTheme;
useFrameworkOfPage();
</script>

<template>
  <Layout>
    <template #sidebar-nav-before><FrameworkSwitch place="sidebar" /></template>
    <template #doc-before><FrameworkSwitch place="page" /></template>
  </Layout>
</template>
