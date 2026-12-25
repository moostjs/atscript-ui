import { useData, useRouter } from "vitepress";
import { nextTick, onMounted, watch } from "vue";
import type { FrameworkFrontmatter } from "../frameworks";

/**
 * Takes the reader of an old link to the place where its heading is now, in place of the old address
 * in the history. Called once, by the layout.
 */
export function useMovedHeadings(): void {
  const { page, hash } = useData();
  const router = useRouter();
  const follow = async () => {
    // After the router is done with the address of the page.
    await nextTick();
    const id = hash.value.slice(1);
    const { variants = {} } = page.value.frontmatter as FrameworkFrontmatter;
    if (!id || id in variants || document.getElementById(id)) return;
    const path = page.value.relativePath.replace(/(^|\/)index\.md$/, "$1").replace(/\.md$/, "");
    // The list is long, and few readers come by an old link.
    const { movedTo } = await import("../moved-headings");
    const target = movedTo(`/${path}`, id);
    if (!target) return;
    // Some moved to a sister site.
    if (URL.canParse(target)) location.replace(target);
    else await router.go(target, { replace: true });
  };
  onMounted(() => {
    watch([() => page.value.relativePath, hash], follow, { immediate: true, flush: "post" });
  });
}
