<script setup lang="ts">
import FrameworkLogo from "../FrameworkLogo.vue";
</script>

<template>
  <section class="slant night">
    <div class="inner">
      <h2>Your first form in ten minutes.</h2>
      <div>
        <a href="/guide/quick-start?framework=vue"><FrameworkLogo of="vue" />Start with Vue</a>
        <a href="/guide/quick-start?framework=react"
          ><FrameworkLogo of="react" />Start with React</a
        >
      </div>
    </div>
  </section>
</template>

<style scoped>
.landing .night {
  padding-block: 112px 96px;
}
/* Down to the footer. */
.landing .night::before {
  background: #471aec;
  clip-path: polygon(0 40px, 100% 0, 100% 100%, 0 100%);
}
.inner {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 28px 48px;
}
.inner > div {
  display: flex;
  flex-wrap: wrap;
  gap: 14px;
}
a {
  display: inline-flex;
  align-items: center;
  gap: 12px;
  padding: 15px 28px;
  border-radius: 999px;
  background: #fff;
  color: #1c1638;
  font-family: var(--font-display);
  font-stretch: 110%;
  font-size: 18px;
  font-weight: 740;
}
a:hover {
  background: #e4dcff;
}
svg {
  height: 24px;
}
.landing .night .logo-react {
  color: #087ea4;
}
</style>
