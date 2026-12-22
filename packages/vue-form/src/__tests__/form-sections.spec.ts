import type { TAtscriptAnnotatedType } from "@atscript/typescript/utils";
import { createFormDef } from "@atscript/ui";
import { enableAutoUnmount, mount, type VueWrapper } from "@vue/test-utils";
import { createSSRApp, defineComponent, h, nextTick, reactive, type VNode } from "vue";
import { renderToString } from "vue/server-renderer";
import { afterEach, describe, expect, it, vi } from "vitest";
import AsForm from "../components/as-form.vue";
import { createDefaultTypes } from "../composables/create-default-types";
import {
  provideAsNestedSectionsStore,
  type AsNestedSectionsStore,
} from "../composables/use-as-nested-sections-store";
import { arrayType, numberProp, objectType, stringProp } from "./helpers";

enableAutoUnmount(afterEach);

/** A labelled object field: a collapsible section (an unlabelled one renders inline). */
const section = (props: Parameters<typeof objectType>[0]) =>
  objectType(props, { "meta.label": "Section" });

const settle = async () => {
  await nextTick();
  await nextTick();
};

function formOf(type: TAtscriptAnnotatedType, value: unknown, props: Record<string, unknown> = {}) {
  const formData = reactive({ value });
  const def = createFormDef(type);
  const render = (): VNode => h(AsForm, { def, formData, types: createDefaultTypes(), ...props });
  return { formData, render };
}

const sections = (w: VueWrapper, level: number) =>
  w.findAll<HTMLDetailsElement>(`details[data-object-level='${level}']`);
const open = (w: VueWrapper, level: number) => sections(w, level).map((d) => d.element.open);
async function toggle(el: HTMLDetailsElement, isOpen: boolean) {
  el.open = isOpen;
  el.dispatchEvent(new Event("toggle"));
  await settle();
}

describe("array rows after a removal", () => {
  const rows = () =>
    objectType({
      rows: arrayType(objectType({ name: stringProp(), address: section({ city: stringProp() }) })),
    });
  const row = (name: string) => ({ name, address: { city: "" } });

  // WHY: the path was fixed at setup, so the moved row and the added one shared one section.
  it("every row has its own path and open state", async () => {
    const { formData, render } = formOf(rows(), { rows: [row("a"), row("b")] });
    const w = mount({ render }, { attachTo: document.body });
    await settle();
    await w.findAll(".as-field-remove-btn")[0]!.trigger("click");
    await w.find(".as-array-add-btn").trigger("click");
    await settle();
    expect(formData.value).toMatchObject({ rows: [{ name: "b" }, {}] });
    const paths = w.findAllComponents({ name: "as-object" }).map((c) => c.props("path"));
    expect(paths).toEqual(["", "rows.0", "rows.0.address", "rows.1", "rows.1.address"]);
    expect(open(w, 2)).toEqual([true, true]);
    await toggle(sections(w, 2)[0]!.element, false);
    expect(open(w, 2)).toEqual([false, true]);
  });

  it("the open state moves with its row, nested sections included", async () => {
    const { render } = formOf(rows(), { rows: ["a", "b", "c", "d"].map(row) });
    const w = mount({ render }, { attachTo: document.body });
    await settle();
    await toggle(sections(w, 2)[1]!.element, false); // b
    await toggle(sections(w, 3)[2]!.element, true); // c's address
    await w.findAll(".as-field-remove-btn")[0]!.trigger("click");
    await settle();
    expect(open(w, 2)).toEqual([false, true, true]);
    expect(open(w, 3)).toEqual([false, true, false]);
  });
});

describe("defaultOpenSections", () => {
  const type = () =>
    objectType({
      billing: section({ city: stringProp() }),
      late: section({ zip: stringProp() }),
    });

  it("starts every section open; closed without it", async () => {
    for (const defaultOpenSections of [true, undefined]) {
      const { render } = formOf(
        type(),
        { billing: { city: "" }, late: { zip: "" } },
        {
          defaultOpenSections,
        },
      );
      const w = mount({ render }, { attachTo: document.body });
      await settle();
      expect(open(w, 1)).toEqual([!!defaultOpenSections, !!defaultOpenSections]);
    }
  });

  it("the server renders them open, and hydration keeps them", async () => {
    const { render } = formOf(
      type(),
      { billing: { city: "" }, late: { zip: "" } },
      { defaultOpenSections: true },
    );
    const html = await renderToString(createSSRApp({ render }));
    expect(html.match(/<details[^>]*>/g)!.map((tag) => / open\b/.test(tag))).toEqual([true, true]);

    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const root = document.createElement("div");
    root.innerHTML = html;
    const app = createSSRApp({ render });
    app.mount(root);
    await settle();
    expect([...root.querySelectorAll("details")].map((d) => d.open)).toEqual([true, true]);
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
    app.unmount();
  });

  it("a section that appears later starts open; the user can close it", async () => {
    let store!: AsNestedSectionsStore;
    const { render } = formOf(type(), { billing: { city: "" }, late: { zip: "" } });
    const Host = defineComponent({
      setup() {
        store = provideAsNestedSectionsStore({ defaultOpen: true });
        return render;
      },
    });
    const w = mount(Host, { attachTo: document.body });
    await settle();
    expect(store.allOpen()).toBe(true);
    store.register("added");
    expect(store.isOpen("added")).toBe(true);
    await toggle(sections(w, 1)[0]!.element, false);
    expect(open(w, 1)).toEqual([false, true]);
  });
});

describe("a form inside another form", () => {
  // a custom field that renders a form of its own, e.g. in a dialog
  function mountNested(between?: () => AsNestedSectionsStore) {
    const inner = formOf(objectType({ address: section({ city: stringProp() }) }), {
      address: { city: "" },
    });
    let store: AsNestedSectionsStore | undefined;
    const Dialog = defineComponent({
      inheritAttrs: false,
      setup() {
        store = between?.();
        return () => h("div", { class: "inner" }, inner.render());
      },
    });
    const outer = formOf(
      objectType({
        address: section({
          city: stringProp(),
          custom: stringProp({ "ui.form.component": "custom" }),
        }),
        count: numberProp(),
      }),
      { address: { city: "Berlin", custom: "" }, count: 1 },
      { components: { custom: Dialog }, trackChanges: true },
    );
    const w = mount({ render: outer.render }, { attachTo: document.body });
    return { w, outer, store: () => store };
  }

  it("starts at the root level with its own sections", async () => {
    const { w } = mountNested();
    await settle();
    const innerSection = () => w.find<HTMLDetailsElement>(".inner details");
    expect(innerSection().attributes("data-object-level")).toBe("1");
    const outerSection = w.find<HTMLDetailsElement>("details");
    await toggle(outerSection.element, true);
    expect(innerSection().element.open).toBe(false);
  });

  it("uses a store provided between the two", async () => {
    const { w, store } = mountNested(() => provideAsNestedSectionsStore());
    await settle();
    store()!.expandAll();
    await settle();
    expect(w.find<HTMLDetailsElement>(".inner details").element.open).toBe(true);
    expect(w.find<HTMLDetailsElement>("details").element.open).toBe(false);
  });

  it("does not read the enclosing form's change tracking", async () => {
    const { w, outer } = mountNested();
    await settle();
    (outer.formData.value as { address: { city: string } }).address.city = "Bonn";
    await settle();
    const dirty = w.findAll("[data-dirty]");
    expect(dirty.length).toBeGreaterThan(0);
    expect(dirty.some((d) => d.element.closest(".inner"))).toBe(false);
  });
});
