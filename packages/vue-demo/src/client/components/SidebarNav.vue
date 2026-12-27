<script setup lang="ts">
import { computed, watch } from "vue";
import { RouterLink, useRouter } from "vue-router";
import { useMounted, usePreferredDark } from "@vueuse/core";
import { useAppPrefs } from "@atscript/vue-table";
import { clientFactory } from "../api/client-factory";
import { useMe } from "../api/use-me";
import { filterNavByPermissions } from "../domain/nav-filter";
import { DEMO_PAGES } from "../domain/pages";
import { DEMO_TABLES } from "../domain/tables";

const router = useRouter();
const { me, logout } = useMe();

const { prefs, save } = useAppPrefs({ url: "/api/db/_presets", clientFactory });

const preferredDark = usePreferredDark();
// The server does not know it: the page starts light, as its HTML is.
const isMounted = useMounted();
const dark = computed(() => {
  const a = prefs.value.appearance;
  if (a === "dark") return true;
  if (a === "light") return false;
  return isMounted.value && preferredDark.value;
});

watch(
  dark,
  (isDark) => {
    if (typeof document === "undefined") return;
    document.documentElement.classList.toggle("dark", isDark);
  },
  { immediate: true },
);

async function toggleDark() {
  await save({ appearance: dark.value ? "light" : "dark" });
}

const visible = computed(() => filterNavByPermissions(DEMO_TABLES, me.value?.permissions));

async function onLogout() {
  await logout();
  await router.push("/login");
}
</script>

<template>
  <nav
    class="max-sm:hidden overflow-y-auto flex flex-col gap-[0.2em] p-$s w-[16em] layer-0 border-r-1 shrink-0"
  >
    <RouterLink to="/" class="nav-brand">
      <img src="/logo.svg" alt="" class="w-[1.5em] h-[1.5em]" />
      <span class="font-700 tracking-[-0.01em]">AtShop</span>
      <span class="ml-auto scope-grey font-mono text-callout text-current/50">demo</span>
    </RouterLink>
    <RouterLink to="/" class="nav-link" active-class="nav-link-active">
      <span class="i-ph:house" aria-hidden="true" />
      <span>Dashboard</span>
    </RouterLink>
    <RouterLink
      v-for="{ path, label, icon } in DEMO_PAGES"
      :key="path"
      :to="path"
      class="nav-link"
      active-class="nav-link-active"
    >
      <span :class="icon" aria-hidden="true" />
      <span>{{ label }}</span>
    </RouterLink>
    <div class="nav-section">Tables</div>
    <RouterLink
      v-for="t in visible"
      :key="t.path"
      :to="`/${t.path}`"
      class="nav-link"
      active-class="nav-link-active"
    >
      <span :class="t.icon" aria-hidden="true" />
      <span>{{ t.label }}</span>
    </RouterLink>
    <div class="mt-auto pt-$s border-t-1 flex flex-col gap-[0.2em]">
      <div v-if="me" class="px-$s py-$xs text-callout text-current/70 truncate">
        Signed in as <strong>{{ me.username }}</strong> ({{ me.roleName }})
      </div>
      <RouterLink to="/preferences" class="nav-link" active-class="nav-link-active">
        <span class="i-ph:gear-six" aria-hidden="true" />
        <span>Preferences</span>
      </RouterLink>
      <button
        type="button"
        class="c8-flat scope-grey nav-link cursor-pointer border-0 bg-transparent text-left w-full font-inherit"
        :aria-label="dark ? 'Switch to light mode' : 'Switch to dark mode'"
        @click="toggleDark"
      >
        <span :class="dark ? 'i-ph:sun' : 'i-ph:moon'" aria-hidden="true" />
        <span>{{ dark ? "Light mode" : "Dark mode" }}</span>
      </button>
      <button
        v-if="me"
        type="button"
        class="c8-flat scope-error nav-link cursor-pointer border-0 bg-transparent text-left w-full font-inherit"
        @click="onLogout"
      >
        <span class="i-ph:sign-out" aria-hidden="true" />
        <span>Log out</span>
      </button>
    </div>
  </nav>
</template>
