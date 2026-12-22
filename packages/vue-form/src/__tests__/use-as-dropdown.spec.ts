import { mount } from "@vue/test-utils";
import { defineComponent, h, nextTick, ref } from "vue";
import { expect, it, vi } from "vitest";
import { useAsDropdown } from "../composables/use-as-dropdown";

it("Escape closes the menu, not what is around it, and focuses the trigger", async () => {
  const Menu = defineComponent({
    setup() {
      const root = ref<HTMLElement | null>(null);
      const { isOpen, toggle } = useAsDropdown(root);
      return () =>
        h("div", { ref: root }, [
          h("button", { class: "trigger", onClick: toggle }),
          isOpen.value ? h("button", { class: "item" }) : null,
        ]);
    },
  });
  const w = mount(Menu, { attachTo: document.body });
  const around = vi.fn();
  window.addEventListener("keydown", around);
  await w.find(".trigger").trigger("click");
  w.find<HTMLElement>(".item").element.focus();
  await w.find(".item").trigger("keydown", { key: "Escape" });
  await nextTick();
  expect(w.find(".item").exists()).toBe(false);
  expect(document.activeElement).toBe(w.find(".trigger").element);
  expect(around).not.toHaveBeenCalled();
  await w.find(".trigger").trigger("keydown", { key: "Escape" });
  expect(around).toHaveBeenCalledTimes(1);
  window.removeEventListener("keydown", around);
  w.unmount();
});
