// The Vue / React switch in the browser. `../frameworks.ts` has the part of the build, and the
// script in the head of every page that decides the framework before anything is painted.
import type { DefaultTheme, EnhanceAppContext } from "vitepress";
import { computed, nextTick, onMounted, ref, watch, type ComputedRef, type Ref } from "vue";
import { useData, useRouter } from "vitepress";
import type { Framework, FrameworkFrontmatter } from "../frameworks";

declare global {
  interface Window {
    /** Decides the framework for a page, remembers it, and says it on `<html>`. */
    __framework: (page: FrameworkFrontmatter) => Framework;
  }
}

/**
 * The framework chosen; `undefined` on the server and until the page is hydrated, when both are
 * in the page. The templates of the pages read it as `$framework`.
 */
const current = ref<Framework>();

export function provideFramework({ app, siteData }: EnhanceAppContext): void {
  Object.defineProperty(app.config.globalProperties, "$framework", { get: () => current.value });
  const { sidebar } = siteData.value.themeConfig as DefaultTheme.Config;
  // The styles hide the items of the other framework; without them "Next page" goes to the right one.
  watch(current, (framework) => {
    if (!framework || !sidebar) return;
    siteData.value = {
      ...siteData.value,
      themeConfig: { ...siteData.value.themeConfig, sidebar: sidebarOf(sidebar, framework) },
    };
    void nextTick(() => (document.documentElement.dataset.frameworkReady = ""));
  });
}

type Item = DefaultTheme.SidebarItem & { framework?: Framework };

function sidebarOf(sidebar: DefaultTheme.Sidebar, framework: Framework): DefaultTheme.Sidebar {
  const shown = (items: Item[]): Item[] =>
    items
      .filter((item) => !item.framework || item.framework === framework)
      .map((item) => (item.items ? { ...item, items: shown(item.items) } : item))
      .filter((item) => item.items?.length !== 0);
  return Object.fromEntries(
    Object.entries(sidebar as Record<string, Item[]>).map(([path, items]) => [path, shown(items)]),
  );
}

/** Follows the reader from page to page. Called once, by the layout. */
export function useFrameworkOfPage(): void {
  const { frontmatter, hash } = useData();
  const choose = () => {
    current.value = window.__framework(frontmatter.value as FrameworkFrontmatter);
  };
  onMounted(() => {
    choose();
    // Before the new page is rendered.
    watch([frontmatter, hash], choose, { flush: "sync" });
  });
}

export function useFramework(): {
  current: Ref<Framework | undefined>;
  /** Whether the page has something to switch. */
  matters: ComputedRef<boolean>;
  /** Whether there is a page for the framework: not when this one is about the other alone. */
  has: (framework: Framework) => boolean;
  choose: (framework: Framework) => void;
} {
  const { frontmatter } = useData();
  const router = useRouter();
  const page = computed(() => frontmatter.value as FrameworkFrontmatter);
  return {
    current,
    matters: computed(() => !!(page.value.counterpart || page.value.variants)),
    has: (framework) =>
      !page.value.framework || page.value.framework === framework || !!page.value.counterpart,
    choose(framework) {
      const { framework: own, counterpart, variants } = page.value;
      if (own && own !== framework) {
        if (counterpart) void router.go(counterpart);
        return;
      }
      const url = new URL(location.href);
      // In the address, so that a copied link opens with the same examples.
      if (variants || url.searchParams.has("framework"))
        url.searchParams.set("framework", framework);
      const keepPlace = placeInPage();
      history.replaceState(history.state, "", url);
      remember(framework);
      document.documentElement.dataset.framework = framework;
      current.value = framework;
      void nextTick(keepPlace);
    },
  };
}

function remember(framework: Framework): void {
  try {
    localStorage.setItem("atscript-ui-framework", framework);
  } catch {
    // Without storage it lasts for this page.
  }
}

/** The blocks above have another height afterwards: what the reader looks at stays where it is. */
function placeInPage(): () => void {
  const parts = document.querySelectorAll<HTMLElement>(".vp-doc > div > :not(.variant)");
  const seen = [...parts].find((part) => part.getBoundingClientRect().bottom > 80);
  const top = seen?.getBoundingClientRect().top ?? 0;
  return () => {
    if (seen) window.scrollBy({ top: seen.getBoundingClientRect().top - top, behavior: "instant" });
  };
}
