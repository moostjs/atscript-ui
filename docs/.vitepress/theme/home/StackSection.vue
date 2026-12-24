<script setup lang="ts">
import SectionHead from "./SectionHead.vue";

const SITES = [
  ["Atscript", "The language of the .as file", "https://atscript.dev"],
  ["Atscript DB", "Database tables and REST from the model", "https://db.atscript.dev"],
  ["Moost", "TypeScript server for the API and workflows", "https://moost.org"],
  ["Atscript OData", "Vue tables and forms for OData services", "https://odata.atscript.dev"],
] as const;
</script>

<template>
  <section>
    <div class="inner">
      <SectionHead
        title="Works well with Atscript UI."
        line="The same .as file can also give you the database tables and the REST API. Take only the projects you need."
      />
      <ul class="show">
        <li v-for="[name, text, href] in SITES" :key="name">
          <h3>
            <a :href="href">{{ name }}</a>
          </h3>
          <p>{{ text }}</p>
          <span aria-hidden="true">{{ href.replace("https://", "") }}</span>
        </li>
      </ul>
    </div>
  </section>
</template>

<style scoped>
ul {
  display: grid;
  gap: 20px;
  padding: 0;
  list-style: none;
}
li {
  position: relative;
  margin: 0;
  padding: 22px 24px 20px;
  border-radius: 12px;
  background: var(--vp-c-brand-soft);
  transition: background-color 0.2s;
}
h3 {
  font-size: 22px;
  font-weight: 760;
  line-height: 1.25;
}
/* The whole card is the link. */
h3 a::after {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: 12px;
}
li:hover {
  background: color-mix(in srgb, var(--vp-c-brand-1) 24%, transparent);
}
li p {
  margin: 6px 0 16px;
  font-size: 15.5px;
  line-height: 1.45;
}
li span {
  color: var(--vp-c-brand-1);
  font-family: var(--vp-font-family-mono);
  font-size: 13px;
  font-weight: 600;
}
@media (min-width: 640px) {
  ul {
    grid-template-columns: 1fr 1fr;
  }
}
@media (min-width: 1080px) {
  ul {
    grid-template-columns: repeat(4, 1fr);
  }
}
@media (max-width: 639px) {
  ul {
    gap: 12px;
  }
  li {
    padding: 16px 18px;
  }
  li p {
    margin-bottom: 8px;
  }
}
</style>
