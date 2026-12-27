<script setup lang="ts">
import { theme } from "./theme";
import AnalyticsSection from "./AnalyticsSection.vue";
import CoverageSection from "./CoverageSection.vue";
import EditSection from "./EditSection.vue";
import FormsSection from "./FormsSection.vue";
import FrameworksSection from "./FrameworksSection.vue";
import HeroSection from "./HeroSection.vue";
import OwnUiSection from "./OwnUiSection.vue";
import SkillSection from "./SkillSection.vue";
import StackSection from "./StackSection.vue";
import StageSection from "./StageSection.vue";
import StartSection from "./StartSection.vue";
import TablesSection from "./TablesSection.vue";
import ThemeSection from "./ThemeSection.vue";
import WorkflowsSection from "./WorkflowsSection.vue";
import "./home.css";
import "./mock.css";
</script>

<template>
  <div
    class="landing"
    :style="{
      '--ui-primary': theme.primary,
      '--ui-radius': theme.radius,
      '--ui-height': theme.height,
    }"
  >
    <HeroSection />
    <StageSection />
    <FrameworksSection />
    <FormsSection />
    <EditSection />
    <TablesSection />
    <AnalyticsSection />
    <WorkflowsSection />
    <OwnUiSection />
    <ThemeSection />
    <CoverageSection />
    <SkillSection />
    <StackSection />
    <StartSection />
  </div>
</template>
