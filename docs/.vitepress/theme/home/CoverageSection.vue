<script setup lang="ts">
import SectionHead from "./SectionHead.vue";

/** The strongest of each kind, and the page that leads to the rest. */
const GROUPS: [title: string, all: string, links: [text: string, href: string][]][] = [
  [
    "Forms",
    "/forms/",
    [
      ["Validation across fields", "/forms/validation"],
      ["Conditional and computed fields", "/forms/dynamic-fields"],
      ["Arrays, unions, tuples", "/forms/arrays"],
      ["Record pickers", "/forms/references"],
      ["Grid layouts", "/forms/grid-layout"],
      ["Consents, passwords, QR codes", "/forms/aooth-components"],
    ],
  ],
  [
    "Tables",
    "/tables/",
    [
      ["Windowed scrolling", "/tables/pagination"],
      ["Filters like “last 7 days”", "/tables/filtering"],
      ["Views shared by a team", "/tables/server-presets"],
      ["CSV export", "/tables/export"],
      ["Custom cells", "/tables/custom-cells"],
      ["Fields hidden by role", "/tables/hidden-fields"],
    ],
  ],
  [
    "Workflows",
    "/workflows/",
    [
      ["Steps with conditions", "/workflows/server-authoring"],
      ["Server errors on the field", "/workflows/form-input"],
      ["Links in emails", "/workflows/outlets-resume"],
      ["State in your database", "/workflows/state-persistence"],
      ["Finish screens and redirects", "/workflows/finish-screens"],
      ["Sign-in and checkout recipes", "/workflows/recipes"],
    ],
  ],
  [
    "Look and language",
    "/styling/",
    [
      ["Dark mode", "/styling/theme#dark-mode"],
      ["Your icons", "/styling/icons"],
      ["CSS without UnoCSS", "/styling/prebuilt-css"],
      ["Your language", "/guide/i18n"],
      ["Numbers, currencies, units", "/forms/locale"],
      ["Next.js", "/guide/nextjs"],
    ],
  ],
];
</script>

<template>
  <section>
    <div class="inner">
      <SectionHead title="What else you get." />
      <div class="groups show">
        <div v-for="[title, all, links] in GROUPS" :key="title">
          <h3>{{ title }}</h3>
          <ul>
            <li v-for="[text, href] in links" :key="text">
              <a :href="href">{{ text }}</a>
            </li>
          </ul>
          <p class="links">
            <a :href="all">See all<span class="visually-hidden"> of {{ title }}</span></a>
          </p>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.groups {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 32px 40px;
}
h3 {
  padding-bottom: 10px;
  border-bottom: 3px solid var(--vp-c-brand-1);
  font-size: 20px;
  font-weight: 760;
}
ul {
  margin: 10px 0 0;
  padding: 0;
  list-style: none;
}
li {
  margin: 0;
}
li a {
  display: block;
  padding: 4px 0;
  font-size: 15.5px;
  line-height: 1.45;
}
li a:hover {
  color: var(--vp-c-brand-1);
  text-decoration: underline;
  text-underline-offset: 4px;
}
.links {
  margin: 10px 0 0;
  font-size: 15px;
}
@media (min-width: 960px) {
  .groups {
    grid-template-columns: repeat(4, 1fr);
  }
}
@media (max-width: 639px) {
  .groups {
    column-gap: 20px;
  }
  li a {
    font-size: 14px;
  }
}
</style>
