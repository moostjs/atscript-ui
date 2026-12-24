<script setup lang="ts">
import VPButton from "vitepress/dist/client/theme-default/components/VPButton.vue";
import FrameworkSwitch from "../FrameworkSwitch.vue";
</script>

<template>
  <section class="hero">
    <div class="paper" aria-hidden="true"></div>
    <div class="inner">
      <div class="text">
        <p class="name">Atscript UI</p>
        <h1>Types in. UI out.</h1>
        <p class="line">
          <span>Forms, tables and workflows from one <code>.as</code> file.</span>
          <span>{{ " " }}For Vue and React.</span>
        </p>
        <FrameworkSwitch place="home" />
        <div class="actions">
          <VPButton href="/guide/quick-start" text="Quick start" />
          <VPButton theme="alt" href="https://github.com/moostjs/atscript-ui" text="GitHub" />
        </div>
      </div>
      <div class="logo" aria-hidden="true"><img src="/logo.svg" alt="" /></div>
    </div>
  </section>
</template>

<style scoped>
.landing .hero {
  margin-top: calc((var(--vp-nav-height) + var(--vp-layout-top-height, 0px)) * -1);
  padding-top: calc(var(--vp-nav-height) + var(--vp-layout-top-height, 0px) + 28px);
  padding-bottom: 52px;
}
/* Dark enough for the white text on it. */
html:not(.dark) .hero {
  --vp-button-brand-bg: var(--vp-c-brand-2);
  --vp-button-brand-hover-bg: var(--vp-c-brand-1);
}
.paper {
  position: absolute;
  inset: 0;
  background-image:
    linear-gradient(var(--vp-c-brand-soft) 1px, transparent 1px),
    linear-gradient(90deg, var(--vp-c-brand-soft) 1px, transparent 1px);
  background-size: 64px 64px;
  opacity: 0.45;
  mask-image: linear-gradient(#000, transparent 85%);
  pointer-events: none;
}
.inner {
  position: relative;
  display: grid;
  justify-items: center;
  gap: 20px;
  text-align: center;
}
.name {
  margin: 0 0 14px;
  color: var(--vp-c-brand-1);
  font-family: var(--font-display);
  font-stretch: 112%;
  font-size: 22px;
  font-weight: 760;
  letter-spacing: -0.01em;
}
h1 {
  font-size: clamp(36px, 10.4vw, 52px);
  font-weight: 820;
  line-height: 1.05;
  letter-spacing: -0.03em;
}
.line {
  margin: 16px 0 0;
  color: var(--vp-c-text-2);
  font-size: 20px;
  line-height: 1.5;
  text-wrap: balance;
}
@media (min-width: 560px) {
  .line span {
    display: block;
  }
}
.line code {
  color: var(--vp-c-brand-1);
  font-family: var(--vp-font-family-mono);
  font-size: 0.92em;
  font-weight: 600;
}
.framework-switch {
  margin: 26px auto 0;
}
.actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 12px;
  margin-top: 22px;
}
.actions :deep(.VPButton) {
  font-family: var(--font-display);
  font-stretch: 112%;
}
/* The logo, with a glow and two rings around it. */
.logo {
  --size: 132px;

  position: relative;
  display: grid;
  place-items: center;
  width: calc(var(--size) * 1.5);
  height: calc(var(--size) * 1.35);
}
.logo img {
  width: var(--size);
  filter: drop-shadow(0 0 40px color-mix(in srgb, var(--vp-c-brand-1) 40%, transparent))
    drop-shadow(0 0 100px color-mix(in srgb, var(--vp-c-brand-1) 30%, transparent));
}
.logo::before,
.logo::after {
  content: "";
  position: absolute;
  top: 50%;
  left: 50%;
  width: calc(var(--size) * 1.48);
  aspect-ratio: 1;
  border: 1px dashed color-mix(in srgb, var(--vp-c-brand-1) 32%, transparent);
  border-radius: 50%;
  translate: -50% -50%;
  animation: turn 60s linear infinite;
}
.logo::after {
  width: calc(var(--size) * 1.96);
  border-color: color-mix(in srgb, var(--vp-c-brand-1) 20%, transparent);
  animation: turn 120s linear infinite reverse;
}
@keyframes turn {
  to {
    rotate: 1turn;
  }
}
@media (prefers-reduced-motion: reduce) {
  .logo::before,
  .logo::after {
    animation: none;
  }
}
@media (min-width: 860px) {
  .landing .hero {
    padding-top: calc(var(--vp-nav-height) + var(--vp-layout-top-height, 0px) + 56px);
    padding-bottom: 84px;
  }
  .inner {
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
    justify-items: start;
    gap: 40px;
    text-align: left;
  }
  .text {
    order: 0;
  }
  .framework-switch {
    margin-inline: 0;
  }
  .actions {
    justify-content: flex-start;
  }
  .logo {
    --size: clamp(230px, 22vw, 290px);
  }
}
@media (max-width: 859px) {
  .logo {
    order: -1;
  }
}
</style>
