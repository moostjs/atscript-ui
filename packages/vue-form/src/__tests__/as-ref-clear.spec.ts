import { focusFirstField } from "@atscript/ui-core/form";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createFormDef,
  resetDefaultClientFactory,
  resetMetaCache,
  setDefaultClientFactory,
  type TOptionalMode,
} from "@atscript/ui";
import { enableAutoUnmount, flushPromises, mount } from "@vue/test-utils";
import { h, nextTick, reactive } from "vue";
import AsForm from "../components/as-form.vue";
import { createDefaultTypes } from "../composables/create-default-types";

// Since 0.1.177 the reference picker's "×" clears the field's value — before,
// it only emptied the search box and the selected reference stayed in the
// model. It empties the field as emptying an input does: an optional reference
// is unset (`undefined`); a required one holds `""` (string key) or `null`
// (any other key) — never its default.

const str = { kind: "", designType: "string", tags: [] };
const USERS_META = {
  searchable: false,
  primaryKeys: ["id"],
  fields: { id: {}, name: {} },
  type: {
    $v: 2,
    metadata: {},
    type: {
      kind: "object",
      tags: [],
      propsPatterns: [],
      props: {
        id: { metadata: { "meta.id": true }, type: str },
        name: { metadata: { "ui.dict.label": true }, type: str },
      },
    },
  },
};

type Exposed = {
  isDirty: boolean;
  getPatch: () => Record<string, unknown>;
  submit: () => void;
};

/** Pins the technical (tri-state) machinery, which stays supported (since 0.1.205). */
const TECHNICAL = { optionalMode: "technical" } as const;

const STORED = { owner: "u1", assignee: "u2", checker: "u1", categoryId: 3, approver: "u2" };

afterEach(() => {
  resetMetaCache();
  resetDefaultClientFactory();
  document.body.innerHTML = "";
});
// Unmounted before the caches reset (after hooks run last-registered first): a mounted
// view re-reads its texts when they are dropped.
enableAutoUnmount(afterEach);

async function mountRefForm(
  initialValue: Record<string, unknown>,
  meta: () => Promise<unknown> = () => Promise.resolve(USERS_META),
  opts: { optionalMode?: TOptionalMode; edit?: boolean } = {},
) {
  setDefaultClientFactory(
    () =>
      ({
        meta,
        query: () =>
          Promise.resolve([
            { id: "u1", name: "Ann" },
            { id: "u2", name: "Bob" },
          ]),
        invalidateMeta: () => {},
      }) as never,
  );
  const { RefClearForm } = await import("./fixtures/ref-forms.as");
  const def = createFormDef(RefClearForm, { mode: opts.edit ? "edit" : "create" });
  for (const f of def.fields) f.valueHelpInfo = { url: "/users", targetField: "id" };
  const formData = reactive({ value: initialValue }) as { value: Record<string, unknown> };
  const wrapper = mount(AsForm as any, {
    props: {
      def,
      formData,
      types: createDefaultTypes(),
      trackChanges: true,
      optionalMode: opts.optionalMode,
    },
    attachTo: document.body,
  });
  await flushPromises();
  await nextTick();
  return { wrapper, formData, vm: wrapper.vm as unknown as Exposed };
}

type Wrapper = Awaited<ReturnType<typeof mountRefForm>>["wrapper"];

function fieldOf(wrapper: Wrapper, label: string) {
  const field = wrapper.findAll(".as-default-field").find(
    (f) =>
      f
        .find(".as-field-label")
        .text()
        .replace(/\s*\*$/, "") === label,
  );
  if (!field) throw new Error(`no field labelled ${label}`);
  return field;
}

const clearBtn = (wrapper: Wrapper, label: string) => fieldOf(wrapper, label).find(".as-ref-clear");
const inputOf = (wrapper: Wrapper, label: string) =>
  fieldOf(wrapper, label).find<HTMLInputElement>(".as-ref-input");

describe("AsRef — the × button clears the value (since 0.1.177)", () => {
  it("an optional reference is unset; the search text goes too; the change is tracked", async () => {
    const { wrapper, formData, vm } = await mountRefForm({ ...STORED }, undefined, TECHNICAL);
    const input = inputOf(wrapper, "Owner");
    await input.setValue("an");
    expect(clearBtn(wrapper, "Owner").exists()).toBe(true);

    await clearBtn(wrapper, "Owner").trigger("click");
    await nextTick();

    expect(formData.value.owner).toBeUndefined();
    expect(input.element.value).toBe("");
    expect(vm.isDirty).toBe(true);
    expect(vm.getPatch()).toEqual({ owner: null });
  });

  it("a required string key holds an empty string and shows its required error", async () => {
    const { wrapper, formData, vm } = await mountRefForm({ ...STORED });

    await clearBtn(wrapper, "Assignee").trigger("click");
    await nextTick();

    expect(formData.value.assignee).toBe("");
    expect(fieldOf(wrapper, "Assignee").find(".as-error-slot").text()).toBe("Assignee is required");
    expect(vm.getPatch()).toEqual({ assignee: "" });
  });

  // The fixture's value help is set on the def by hand, not annotated: the validator
  // sees a plain string field. An annotated picker fails as required (since 0.1.198).
  it("a required string key with a hand-set value help (no annotation) holds an empty string and shows no error", async () => {
    const { wrapper, formData } = await mountRefForm({ ...STORED });

    await clearBtn(wrapper, "Checker").trigger("click");
    await nextTick();

    expect(formData.value.checker).toBe("");
    expect(fieldOf(wrapper, "Checker").find(".as-error-slot").text()).toBe("");
  });

  // A number key must not fall back to `0`: that is a valid number, so the
  // form would submit a reference to row 0.
  it("a required number key holds null, shows an error and blocks the submit", async () => {
    const { wrapper, formData, vm } = await mountRefForm({ ...STORED });

    await clearBtn(wrapper, "Category").trigger("click");
    await nextTick();

    expect(formData.value.categoryId).toBeNull();
    expect(fieldOf(wrapper, "Category").find(".as-error-slot").text()).not.toBe("");
    expect(vm.getPatch()).toEqual({ categoryId: null });
    vm.submit();
    expect(wrapper.emitted("submit")).toBeUndefined();
    expect(wrapper.emitted("error")).toHaveLength(1);
  });

  it("a key with @meta.default stays empty — the default is not picked again", async () => {
    const { wrapper, formData } = await mountRefForm({ ...STORED });

    await clearBtn(wrapper, "Approver").trigger("click");
    await nextTick();

    expect(formData.value.approver).toBe("");
    expect(clearBtn(wrapper, "Approver").exists()).toBe(false);
  });

  it("clearing back to the stored state (nothing stored) leaves the form clean", async () => {
    const { owner: _owner, ...stored } = STORED;
    const { wrapper, formData, vm } = await mountRefForm(stored);
    formData.value.owner = "u1";
    await nextTick();
    expect(vm.isDirty).toBe(true);

    await clearBtn(wrapper, "Owner").trigger("click");
    await nextTick();

    expect(formData.value.owner).toBeUndefined();
    expect(vm.isDirty).toBe(false);
    expect(vm.getPatch()).toEqual({});
  });

  it("focus is in the input after the click, which keeps an emptied optional field in place", async () => {
    const { wrapper } = await mountRefForm({ ...STORED }, undefined, TECHNICAL);

    await clearBtn(wrapper, "Owner").trigger("click");
    await nextTick();

    expect(document.activeElement).toBe(inputOf(wrapper, "Owner").element);
    expect(fieldOf(wrapper, "Owner").find(".as-no-data").exists()).toBe(false);
  });

  it("is shown for a value without search text, and for search text without a value", async () => {
    const { wrapper } = await mountRefForm({ ...STORED, assignee: "" });
    // the dictionary's label (`@ui.dict.label`) shows with the code (since 0.1.207)
    expect(inputOf(wrapper, "Owner").element.value).toBe("Ann (u1)");
    expect(clearBtn(wrapper, "Owner").exists()).toBe(true);

    // Nothing to clear on the empty required field until something is typed.
    expect(clearBtn(wrapper, "Assignee").exists()).toBe(false);
    const input = inputOf(wrapper, "Assignee");
    await input.setValue("bo");
    expect(clearBtn(wrapper, "Assignee").exists()).toBe(true);
    await clearBtn(wrapper, "Assignee").trigger("click");
    await nextTick();
    expect(input.element.value).toBe("");
    expect(clearBtn(wrapper, "Assignee").exists()).toBe(false);
  });

  it("is not shown on a disabled or read-only reference", async () => {
    const { wrapper } = await mountRefForm({ ...STORED, locked: "u1", fixed: "u1" });
    expect(inputOf(wrapper, "Locked").exists()).toBe(true);
    expect(inputOf(wrapper, "Fixed").exists()).toBe(true);
    expect(clearBtn(wrapper, "Locked").exists()).toBe(false);
    expect(clearBtn(wrapper, "Fixed").exists()).toBe(false);
  });
});

// The label row's unset × set the model only: the field's own × also empties the
// search and clears what the last pick filled. A reference field shows one ×.
describe("AsRef — one unset × per field", () => {
  const unsetButtons = (wrapper: Wrapper, label: string) =>
    fieldOf(wrapper, label).findAll(".as-ref-clear, .as-field-remove-btn");

  it("an optional reference unsets through its own ×; its label row has none", async () => {
    const { wrapper } = await mountRefForm({ ...STORED }, undefined, TECHNICAL);
    expect(clearBtn(wrapper, "Owner").exists()).toBe(true);
    expect(unsetButtons(wrapper, "Owner")).toHaveLength(1);

    // Emptied and typed into again: the field is held, still one ×.
    await clearBtn(wrapper, "Owner").trigger("click");
    await nextTick();
    await inputOf(wrapper, "Owner").setValue("an");
    expect(clearBtn(wrapper, "Owner").exists()).toBe(true);
    expect(unsetButtons(wrapper, "Owner")).toHaveLength(1);
  });

  it("the plain input shown when the target cannot be reached keeps the label-row ×", async () => {
    const { wrapper } = await mountRefForm(
      { ...STORED },
      () => Promise.reject(new Error("down")),
      TECHNICAL,
    );
    const owner = fieldOf(wrapper, "Owner");
    expect(owner.find(".as-ref-input").exists()).toBe(false);
    expect(owner.find(".as-field-header-row .as-field-remove-btn").exists()).toBe(true);
    expect(unsetButtons(wrapper, "Owner")).toHaveLength(1);
  });

  // The spinner has no × of its own: a hung request would leave the field stuck.
  it("keeps the label-row × while the target loads; the picker's own × replaces it", async () => {
    let loadMeta!: (meta: unknown) => void;
    const { wrapper } = await mountRefForm(
      { ...STORED },
      () => new Promise((resolve) => (loadMeta = resolve)),
      TECHNICAL,
    );
    const owner = () => fieldOf(wrapper, "Owner");
    expect(owner().find(".as-ref-loading").exists()).toBe(true);
    expect(owner().find(".as-field-header-row .as-field-remove-btn").exists()).toBe(true);
    expect(unsetButtons(wrapper, "Owner")).toHaveLength(1);

    loadMeta(USERS_META);
    await flushPromises();
    await nextTick();
    expect(clearBtn(wrapper, "Owner").exists()).toBe(true);
    expect(owner().find(".as-field-header-row .as-field-remove-btn").exists()).toBe(false);
  });

  // WHY: a business optional reference (the default since 0.1.205) offers only its own × — none while loading or unreachable.
  it("a business optional reference has no label-row × — loading or unreachable", async () => {
    const metas: Array<() => Promise<unknown>> = [
      () => new Promise(() => {}),
      () => Promise.reject(new Error("down")),
    ];
    for (const [i, meta] of metas.entries()) {
      resetMetaCache();
      const { wrapper } = await mountRefForm({ ...STORED }, meta);
      expect(unsetButtons(wrapper, "Owner"), `#${i}`).toHaveLength(0);
      wrapper.unmount();
    }
  });

  it("a disabled or read-only reference has no unset × — loading, loaded or unreachable", async () => {
    const metas: Array<() => Promise<unknown>> = [
      () => new Promise(() => {}),
      () => Promise.resolve(USERS_META),
      () => Promise.reject(new Error("down")),
    ];
    for (const [i, meta] of metas.entries()) {
      resetMetaCache();
      const { wrapper } = await mountRefForm(
        { ...STORED, locked: "u1", fixed: "u2" },
        meta,
        TECHNICAL,
      );
      for (const label of ["Locked", "Fixed"]) {
        expect(unsetButtons(wrapper, label), `${label} #${i}`).toHaveLength(0);
      }
      wrapper.unmount();
    }
  });
});

describe("AsRef — business mode × (since 0.1.205)", () => {
  // WHY: a business edit form clears an optional reference to null, so a whole-record update clears it too.
  it("an optional reference's × writes null on an edit form, undefined on a create form", async () => {
    const edit = await mountRefForm({ ...STORED }, undefined, { edit: true });
    await clearBtn(edit.wrapper, "Owner").trigger("click");
    await nextTick();
    expect(edit.formData.value.owner).toBeNull();
    expect(edit.vm.getPatch()).toEqual({ owner: null });
    edit.wrapper.unmount();

    const create = await mountRefForm({ ...STORED });
    await clearBtn(create.wrapper, "Owner").trigger("click");
    await nextTick();
    expect(create.formData.value.owner).toBeUndefined();
  });
});

// WHY: the picker of the new form stayed the old one, and listed the old form's dictionary.
it("a form of another type reads the dictionary of its own field", async () => {
  const asked: string[] = [];
  setDefaultClientFactory(((url: string) => ({
    meta: async () => (asked.push(url), USERS_META),
    query: async () => [{ id: "u1", name: "Ann" }],
    invalidateMeta: () => {},
  })) as never);
  const { RefClearForm, RefOtherForm } = await import("./fixtures/ref-forms.as");
  const defOf = (type: typeof RefClearForm | typeof RefOtherForm, url: string) => {
    const def = createFormDef(type);
    for (const f of def.fields) f.valueHelpInfo = { url, targetField: "id" };
    return def;
  };
  const wrapper = mount(AsForm as any, {
    props: {
      def: defOf(RefClearForm, "/users"),
      formData: reactive({ value: {} }),
      types: createDefaultTypes(),
    },
  });
  await flushPromises();
  await wrapper.setProps({ def: defOf(RefOtherForm, "/teams") });
  await flushPromises();
  expect(asked).toEqual(["/users", "/teams"]);
});

// WHY: it asks nothing while it is hidden, so it stays loading, and the dialog kept the focus.
it("a hidden one before the first field does not keep the focus from it", async () => {
  const meta = vi.fn(() => Promise.resolve(USERS_META));
  setDefaultClientFactory(() => ({ meta }) as never);
  const { RefHiddenFirstForm } = await import("./fixtures/ref-forms.as");
  const def = createFormDef(RefHiddenFirstForm);
  def.fields.find((f) => f.path === "shop")!.valueHelpInfo = { url: "/shops", targetField: "id" };
  const formData = reactive({ value: {} });
  const wrapper = mount(
    () =>
      h("div", { role: "dialog", tabindex: -1 }, [
        h(AsForm, { def, formData, types: createDefaultTypes() }),
      ]),
    { attachTo: document.body },
  );
  await flushPromises();
  const dialog = wrapper.get<HTMLElement>("[role=dialog]").element;
  dialog.focus();
  focusFirstField(dialog);
  expect(meta).not.toHaveBeenCalled();
  expect(document.activeElement).toBe(wrapper.get("input[name=weight]").element);
});
