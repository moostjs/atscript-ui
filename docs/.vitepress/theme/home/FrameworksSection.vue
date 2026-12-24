<script setup lang="ts">
import FrameworkLogo from "../FrameworkLogo.vue";
import SectionHead from "./SectionHead.vue";
import FormReact from "./snippets/form.react.md";
import FormVue from "./snippets/form.vue.md";
</script>

<template>
  <section>
    <div class="inner">
      <SectionHead
        title="Vue or React? Same file."
        line="Both frameworks read the same order.as. You import it and pass it to the AsForm component for Vue or for React."
      >
        <a href="/guide/installation">Install for Vue</a>
        <a href="/guide/installation-react">Install for React</a>
      </SectionHead>
      <div class="show">
        <p class="file">order.as</p>
        <div class="panes">
          <figure class="vue">
            <figcaption><FrameworkLogo of="vue" />OrderForm.vue</figcaption>
            <FormVue />
          </figure>
          <figure class="react">
            <figcaption><FrameworkLogo of="react" />OrderForm.tsx</figcaption>
            <FormReact />
          </figure>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.file {
  width: max-content;
  margin: 0 auto;
  padding: 9px 22px;
  border-radius: 8px;
  background: var(--vp-c-brand-1);
  color: var(--vp-c-bg);
  font-family: var(--vp-font-family-mono);
  font-size: 16px;
  font-weight: 700;
  line-height: 24px;
}
/* From the file to both. */
.panes {
  position: relative;
  display: grid;
  gap: 24px;
  padding-top: 32px;
}
.panes::before,
.panes::after {
  content: "";
  position: absolute;
  top: 0;
  left: 50%;
  height: 32px;
  border-left: 2px solid var(--vp-c-brand-1);
}
figure {
  --own: #41b883;

  position: relative;
  min-width: 0;
  margin: 0;
  border: 2px solid var(--own);
  border-radius: 12px;
  background: color-mix(in srgb, var(--own) 7%, var(--vp-c-bg));
  overflow: hidden;
}
.react {
  --own: #149eca;
}
figcaption {
  padding: 14px 20px 0;
  font-family: var(--vp-font-family-mono);
  font-size: 14px;
  font-weight: 600;
}
figcaption svg {
  position: absolute;
  right: 24px;
  bottom: 22px;
  height: 92px;
}
figure :deep(pre) {
  position: relative;
  padding: 10px 0 18px;
}
/* The same line in both. */
figure :deep(.line:first-child) {
  display: inline-block;
  margin-left: -8px;
  padding: 2px 8px;
  border-radius: 5px;
  background: color-mix(in srgb, var(--vp-c-brand-1) 12%, transparent);
}
@media (max-width: 639px) {
  figcaption svg {
    right: 16px;
    bottom: 16px;
    height: 56px;
  }
}
@media (min-width: 960px) {
  .panes {
    grid-template-columns: 1fr 1fr;
    padding-top: 56px;
  }
  .panes::before {
    height: 28px;
  }
  .panes::after {
    top: 28px;
    left: 25%;
    width: 50%;
    height: 28px;
    border: 2px solid var(--vp-c-brand-1);
    border-bottom: 0;
    border-radius: 10px 10px 0 0;
  }
}
</style>
