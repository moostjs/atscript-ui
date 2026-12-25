import {
  createFormDef,
  resetMetaCache,
  setValueHelpCacheTtl,
  type ClientFactory,
} from "@atscript/ui";
import { enableAutoUnmount, flushPromises, mount } from "@vue/test-utils";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { h, nextTick, reactive } from "vue";
import AsForm from "../components/as-form.vue";
import { createDefaultTypes } from "../composables/create-default-types";
import { OptionalMultiselect, TagsForm } from "./fixtures/multiselect-forms.as";
import { RefOtherForm } from "./fixtures/ref-forms.as";
import { mountForm } from "./helpers";

const text = { kind: "", designType: "string", tags: [] };
const META = {
  searchable: false,
  primaryKeys: ["code"],
  fields: { code: {}, name: {} },
  type: {
    $v: 2,
    metadata: {},
    type: {
      kind: "object",
      tags: [],
      propsPatterns: [],
      props: {
        code: { metadata: { "meta.id": true }, type: text },
        name: { metadata: { "ui.dict.label": true }, type: text },
      },
    },
  },
};
const USERS = [
  { code: "ANN", name: "Ann" },
  { code: "BER", name: "Bert" },
  { code: "CAT", name: "Cat" },
];

beforeEach(() => {
  setValueHelpCacheTtl(-1);
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
});
afterEach(() => {
  vi.useRealTimers();
  resetMetaCache();
  setValueHelpCacheTtl(5000);
  document.body.innerHTML = "";
});
enableAutoUnmount(afterEach);

/** A press of Enter; whether the browser would submit the form with it. */
async function enter(input: Element, init: KeyboardEventInit = {}) {
  const event = new KeyboardEvent("keydown", {
    key: "Enter",
    bubbles: true,
    cancelable: true,
    ...init,
  });
  input.dispatchEvent(event);
  await flushPromises();
  await nextTick();
  return !event.defaultPrevented;
}

/** A reference field, open; `answers` are the searches under way, to be answered by hand. */
async function openOwner(value: { owner?: string; country?: string; without?: string } = {}) {
  const answers: { asked: string; ok: () => void; fail: () => void }[] = [];
  const query = (request: unknown) => {
    const asked = JSON.stringify(request);
    return new Promise<unknown[]>((resolve, reject) => {
      const without = /"name":"(\w+)"/.exec(asked)?.[1];
      const found = USERS.filter((user) =>
        without ? user.name !== without : !/ber/i.test(asked) || user.code === "BER",
      );
      answers.push({ asked, ok: () => resolve(found), fail: () => reject(new Error("offline")) });
    });
  };
  const clientFactory = (() => ({ meta: async () => META, query })) as unknown as ClientFactory;
  const def = createFormDef(RefOtherForm);
  def.fields.find((f) => f.path === "owner")!.valueHelpInfo = {
    url: "/users",
    targetField: "code",
    fill: [{ local: "country", target: "name" }],
    // The rows are all but the one with this name.
    hostFilter: [{ target: "name", local: "without" }],
  };
  const formData = reactive({ value });
  const props = { def, formData, types: createDefaultTypes(), clientFactory };
  const wrapper = mount(() => h(AsForm, props), { attachTo: document.body });
  await flushPromises();
  const answer = async (how: "ok" | "fail" = "ok") => {
    answers.at(-1)![how]();
    await flushPromises();
    await nextTick();
  };
  const input = wrapper.find<HTMLInputElement>(".as-ref-input");
  // The rows, and the text of a stored value: there before the user comes.
  for (const asked of answers) asked.ok();
  await flushPromises();
  await input.trigger("focus");
  await flushPromises();
  await nextTick();
  expect(wrapper.findAll(".as-ref-item")).toHaveLength(3);
  return { wrapper, formData, input, answers, answer };
}

// WHY: the first row of the rows before was picked: "ber" and Enter wrote "ANN".
it("Enter picks no row of an earlier search: it searches at once, then picks from what came", async () => {
  const { formData, input, answers, answer, wrapper } = await openOwner();
  await input.setValue("ber");
  expect(await enter(input.element)).toBe(false);
  expect(formData.value.owner).toBeUndefined();
  expect(answers.at(-1)!.asked).toMatch(/ber/i);
  // While the request runs the form was submitted, with the value before.
  expect(await enter(input.element)).toBe(false);
  expect(answers).toHaveLength(2);
  await answer();
  expect(wrapper.findAll(".as-ref-item")).toHaveLength(1);
  expect(await enter(input.element)).toBe(false);
  expect(formData.value.owner).toBe("BER");
  // The list is closed: now it submits.
  expect(await enter(input.element)).toBe(true);
});

it("after a search that failed, Enter searches again", async () => {
  const { wrapper, formData, input, answers, answer } = await openOwner();
  const status = () => wrapper.find(".as-ref-status");
  await input.setValue("ber");
  await enter(input.element);
  await answer("fail");
  // It is not "No results": nobody knows.
  expect(status().text()).toBe("The search failed. Press Enter to try again.");
  expect(await enter(input.element)).toBe(false);
  expect(answers).toHaveLength(3);
  await answer();
  expect(status().exists()).toBe(false);
  await enter(input.element);
  expect(formData.value.owner).toBe("BER");
});

it("the Enter of an input method is left alone, and so is that of the button next to the input", async () => {
  const { wrapper, formData, input } = await openOwner();
  await input.setValue("ber");
  expect(await enter(input.element, { isComposing: true })).toBe(true);
  expect(formData.value.owner).toBeUndefined();
  expect(await enter(wrapper.find(".as-ref-clear").element)).toBe(true);
});

it("a multiselect without a match does not submit", async () => {
  const { wrapper, formData } = mountForm(OptionalMultiselect, {
    initialValue: { tags: ["a"] },
    attachTo: document.body,
  });
  const input = wrapper.find<HTMLInputElement>(".as-multi-select-input");
  await input.trigger("focus");
  await flushPromises();
  await input.setValue("zzz");
  await flushPromises();
  expect(document.querySelectorAll(".as-multi-select-item")).toHaveLength(0);
  expect(await enter(input.element)).toBe(false);
  expect(formData.value.tags).toEqual(["a"]);
  await input.trigger("keydown", { key: "Escape" });
  await flushPromises();
  expect(await enter(input.element)).toBe(true);
});

it("a tag that is refused does not submit either", async () => {
  const { wrapper } = mountForm(TagsForm, { initialValue: { synonyms: ["a"] } });
  const input = wrapper.find<HTMLInputElement>(".as-multi-select-input");
  await input.setValue("a");
  expect(await enter(input.element)).toBe(false);
});

const marked = () =>
  document.querySelector(".as-ref-item[data-highlighted]")?.textContent ?? "none";
const press = async (
  input: { trigger: (event: string, init: object) => Promise<void> },
  key: string,
) => {
  await input.trigger("keydown", { key });
  await flushPromises();
  await nextTick();
};

// WHY: the list marked its first row, and Enter right after Tab wrote it over the stored value.
it("the open list marks the stored row; Enter closes it and changes nothing, the next one submits", async () => {
  const { formData, input, wrapper } = await openOwner({ owner: "BER", country: "my own" });
  expect(marked()).toContain("BER");
  expect(await enter(input.element)).toBe(false);
  expect(formData.value).toEqual({ owner: "BER", country: "my own" });
  expect(wrapper.findAll(".as-ref-item")).toHaveLength(0);
  expect(await enter(input.element)).toBe(true);

  // Opened by a key, it is the same; the arrows go on from there.
  await press(input, "ArrowDown");
  expect(marked()).toContain("BER");
  await press(input, "ArrowDown");
  expect(marked()).toContain("CAT");
  await enter(input.element);
  expect(formData.value).toEqual({ owner: "CAT", country: "Cat" });
});

it.each([undefined, "ZOE"])(
  "with a stored %s, in no row, none is marked until the user moves",
  async (owner) => {
    const { formData, input, wrapper } = await openOwner(owner ? { owner } : {});
    expect(marked()).toBe("none");
    expect(await enter(input.element)).toBe(false);
    expect(formData.value.owner).toBe(owner);
    expect(wrapper.findAll(".as-ref-item")).toHaveLength(3);
    await press(input, "ArrowDown");
    expect(marked()).toContain("ANN");
    await enter(input.element);
    expect(formData.value.owner).toBe("ANN");
  },
);

it("a row under the pointer is marked, and so is the first of a search", async () => {
  const { formData, input, wrapper, answer } = await openOwner({ owner: "BER" });
  await wrapper.findAll(".as-ref-item")[2]!.trigger("pointermove");
  await nextTick();
  expect(marked()).toContain("CAT");
  await input.setValue("a");
  expect(await enter(input.element)).toBe(false);
  await answer();
  expect(marked()).toContain("ANN");
  await enter(input.element);
  expect(formData.value.owner).toBe("ANN");
});

// WHY: Reka marked the first row again, which was the marked one already, so it stayed marked.
it.each(["×", "the app"])("cleared by %s in the open list, no row is marked", async (by) => {
  const { formData, input, wrapper } = await openOwner({ owner: "ANN" });
  expect(marked()).toContain("ANN");
  if (by === "×") {
    await wrapper.find(".as-ref-clear").trigger("click");
    await flushPromises();
  } else formData.value.owner = undefined;
  await flushPromises();
  await nextTick();
  expect(marked()).toBe("none");
  expect(await enter(input.element)).toBe(false);
  expect(formData.value).toEqual({});
  expect(wrapper.findAll(".as-ref-item")).toHaveLength(3);
  await press(input, "ArrowDown");
  await enter(input.element);
  expect(formData.value).toEqual({ owner: "ANN", country: "Ann" });
});

it("after a move or a search, × leaves no row marked either", async () => {
  const { formData, input, wrapper, answer } = await openOwner({ owner: "BER" });
  await press(input, "ArrowUp");
  expect(marked()).toContain("ANN");
  await wrapper.find(".as-ref-clear").trigger("click");
  await flushPromises();
  await nextTick();
  expect(marked()).toBe("none");
  await input.setValue("ber");
  await enter(input.element);
  await answer();
  expect(marked()).toContain("BER");
  await wrapper.find(".as-ref-clear").trigger("click");
  await flushPromises();
  await answer();
  expect(wrapper.findAll(".as-ref-item")).toHaveLength(3);
  expect(marked()).toBe("none");
  await enter(input.element);
  expect(formData.value).toEqual({});
});

it("another value written by the app moves the mark of the open list to its row", async () => {
  const { formData, input } = await openOwner({ owner: "ANN" });
  for (const [owner, row] of [
    ["CAT", "CAT"],
    ["ZOE", "none"],
    ["BER", "BER"],
  ]) {
    formData.value.owner = owner;
    await flushPromises();
    await nextTick();
    expect(marked()).toContain(row);
    if (row === "none") await enter(input.element);
    expect(formData.value.owner).toBe(owner);
  }
});

it("the rows of the open list change: the mark is on the stored row, if it is there", async () => {
  const { formData, input, answer, wrapper } = await openOwner({ owner: "BER" });
  for (const [without, row] of [
    ["Ann", "BER"],
    ["Bert", "none"],
    ["Cat", "BER"],
  ]) {
    formData.value.without = without;
    await flushPromises();
    await answer();
    expect(wrapper.findAll(".as-ref-item")).toHaveLength(2);
    expect(marked()).toContain(row);
  }
  await enter(input.element);
  expect(formData.value).toEqual({ owner: "BER", without: "Cat" });
});
