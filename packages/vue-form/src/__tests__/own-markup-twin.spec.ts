import { createFormData, createFormDef } from "@atscript/ui";
import { installDynamicResolver } from "@atscript/ui-fns";
import { DOMWrapper, enableAutoUnmount, flushPromises, mount } from "@vue/test-utils";
import { afterEach, expect, it } from "vitest";
import { defineComponent, h, markRaw, reactive, toRaw, type Component } from "vue";
import AsForm from "../components/as-form.vue";
import type { AsFormExposed } from "../components/types";
import { createDefaultTypes } from "../composables/create-default-types";
import type { UseAsFormReturn } from "../composables/use-as-form";
import { WholeOrder } from "./fixtures/own-markup.as";
import { pickVariant } from "./helpers";
import OwnForm from "./own-markup/OwnForm.vue";

installDynamicResolver();
enableAutoUnmount(afterEach);

/** Says on an element around `component` what `<AsField>` gave it. */
const observed = (component: Component) =>
  markRaw(
    defineComponent({
      inheritAttrs: false,
      setup: (_, { attrs }) => {
        return () =>
          h(
            "div",
            {
              "data-path": attrs.path,
              "data-dirty": attrs["is-dirty"],
              "data-error": attrs.error,
              hidden: attrs.hidden,
            },
            [h(component, attrs)],
          );
      },
    }),
  );
const observedTypes = Object.fromEntries(
  Object.entries(createDefaultTypes()).map(([type, component]) => [type, observed(component!)]),
);

interface Player {
  root: DOMWrapper<Element>;
  data: { value: any };
  events: () => unknown[];
  isDirty: () => boolean;
  getPatch: () => unknown;
  reset: () => Promise<void>;
  revert: () => Promise<void>;
  setErrors: (errors: Record<string, string>) => void;
  /** The errors of fields that do not show. */
  message: () => string;
  price: (text: string) => Promise<void>;
  add: (path: string) => Promise<void>;
  remove: (path: string, index: number) => Promise<void>;
  toggle: (path: string, on: boolean) => Promise<void>;
  variant: (path: string, label: string) => Promise<void>;
}

const newData = () => reactive(createFormData(WholeOrder)) as { value: any };
const at = (root: DOMWrapper<Element>, path: string) => root.find(`[data-path="${path}"]`);
/** Without the spaces, which the two write in other places. */
const textOf = (root: DOMWrapper<Element>, selector: string) =>
  root
    .findAll(selector)
    .map((one) => one.text().replace(/\s+/g, ""))
    .join();
const named = (within: DOMWrapper<Element>, text: string) =>
  within.findAll("button").find((button) => button.text().includes(text))!;

function withOurFields(): Player {
  const data = newData();
  const wrapper = mount(AsForm as Component, {
    props: {
      def: createFormDef(WholeOrder),
      formData: data,
      types: observedTypes,
      trackChanges: true,
      defaultOpenSections: true,
    },
    attachTo: document.body,
  });
  const form = wrapper.vm as unknown as AsFormExposed;
  const root = wrapper.find("form");
  return {
    root,
    data,
    events: () => [wrapper.emitted("submit"), wrapper.emitted("error")],
    isDirty: () => form.isDirty,
    getPatch: () => form.getPatch(),
    reset: () => form.reset(),
    revert: () => form.revert(),
    setErrors: (errors) => form.setErrors(errors),
    message: () => textOf(root, ".as-form-error-message"),
    async price(text) {
      const [integer, decimals] = text.split(".");
      const [first, second] = at(root, "price").findAll("input");
      await first!.trigger("focus");
      await first!.setValue(integer);
      await second!.setValue(decimals);
      await second!.trigger("blur");
    },
    add: (path) => at(root, path).findAll(".as-array-add-btn").at(-1)!.trigger("click"),
    remove: (path, index) =>
      at(root, `${path}.${index}`).find(".as-field-remove-btn").trigger("click"),
    toggle: (path, on) =>
      on
        ? named(at(root, path), "Add").trigger("click")
        : at(root, path).find(".as-field-remove-btn").trigger("click"),
    variant: (path, label) => pickVariant(at(root, path) as never, label),
  };
}

function withComposables(): Player {
  const data = newData();
  const wrapper = mount(OwnForm, {
    props: { def: createFormDef(WholeOrder), formData: data },
    attachTo: document.body,
  });
  const form = (wrapper.vm as unknown as { form: UseAsFormReturn }).form;
  const root = wrapper.find("form");
  return {
    root,
    data,
    events: () => [wrapper.emitted("submit"), wrapper.emitted("error")],
    isDirty: () => form.patch!.isDirty.value,
    getPatch: () => form.patch!.getPatch(),
    reset: () => form.reset(),
    revert: () => form.revert(),
    setErrors: (errors) => form.setErrors(errors),
    message: () => textOf(root, ".message"),
    async price(text) {
      const input = at(root, "price").find("input");
      await input.trigger("focus");
      await input.setValue(text);
      await input.trigger("blur");
    },
    add: (path) => at(root, path).findAll("button.add").at(-1)!.trigger("click"),
    remove: (path, index) =>
      at(root, path).findAll(":scope > div > .remove")[index]!.trigger("click"),
    toggle: (path) => at(root, path).find("button").trigger("click"),
    variant: async (path, label) => {
      const choice = at(root, path)
        .findAll("label")
        .find((one) => one.text().includes(label))!;
      await choice.find("input").setValue(true);
    },
  };
}

/** What a user sees of each field, by its path. */
function shown({ root }: Player) {
  const fields: Record<string, { error?: string; dirty?: string }> = {};
  for (const element of root.findAll("[data-path]")) {
    const path = element.attributes("data-path")!;
    if (!path || path in fields || element.element.closest("[hidden]")) continue;
    fields[path] = {
      error: element.attributes("data-error"),
      dirty: element.attributes("data-dirty"),
    };
  }
  return fields;
}

const state = (player: Player) => ({
  data: structuredClone(toRaw(player.data.value)),
  fields: shown(player),
  events: player.events(),
  dirty: player.isDirty(),
  patch: player.getPatch(),
  message: player.message(),
});

const type =
  (path: string, text: string, leave = true) =>
  async ({ root }: Player) => {
    const input = at(root, path).find("input, select");
    await input.trigger("focus");
    await input.setValue(text);
    if (leave) await input.trigger("blur");
  };
const tick = (path: string, checked: boolean) => async (player: Player) => {
  await at(player.root, path).find("input").setValue(checked);
};
const submit = (player: Player) => player.root.trigger("submit");

const STEPS: [string, (player: Player) => unknown][] = [
  ["type", type("product", "Mug", false)],
  ["empty a required text before any submit", type("product", "")],
  ["submit what is empty", submit],
  ["repair", type("product", "Mug")],
  ["empty it again: the error is back at once", type("product", "", false)],
  ["and gone with the next letter", type("product", "M", false)],
  ["a number that is refused", type("pieces", "0")],
  ["a number", type("pieces", "12")],
  ["empty an optional text", type("note", "")],
  ["an optional text", type("note", "Fragile")],
  ["a decimal", (player) => player.price("12.50")],
  ["a date", type("due", "2027-01-31")],
  ["a choice", type("speed", "fast")],
  ["show a field", tick("gift", true)],
  ["submit with it", submit],
  ["fill it", type("card", "Yours")],
  ["hide it", tick("gift", false)],
  ["inside an object", type("shipTo.city", "Bonn")],
  ["switch a group on", (player) => player.toggle("billTo", true)],
  ["fill the group", type("billTo.company", "ACME")],
  ["empty in the group", type("billTo.company", "")],
  ["switch the group off", (player) => player.toggle("billTo", false)],
  ["a row", (player) => player.add("serials")],
  ["two rows", (player) => player.add("serials")],
  ["three rows", (player) => player.add("serials")],
  ["the first", type("serials.0", "A")],
  ["the third", type("serials.2", "C")],
  ["submit with an empty row", submit],
  ["the first row goes, and the error moves", (player) => player.remove("serials", 0)],
  ["type in the row that moved", type("serials.1", "C2")],
  ["repair the other", type("serials.0", "B")],
  ["a row that is an object", (player) => player.add("contacts")],
  ["another", (player) => player.add("contacts")],
  ["its text", type("contacts.1.name", "Eve")],
  ["a list in it", (player) => player.add("contacts.1.phones")],
  ["its row", type("contacts.1.phones.0", "555")],
  ["the first contact goes", (player) => player.remove("contacts", 0)],
  ["type in the one that moved", type("contacts.0.phones.0", "556")],
  ["a tuple", type("size.0", "3")],
  ["its other place", type("size.1", "4")],
  ["a shape", type("payment.holder", "Ada")],
  ["another shape", (player) => player.variant("payment", "By transfer")],
  ["its field", type("payment.bank", "ING")],
  ["the first shape again, as it was", (player) => player.variant("payment", "By card")],
  ["submit", submit],
  [
    "errors of the server",
    (player) => player.setErrors({ product: "Sold out", "contacts.0.name": "Unknown" }),
  ],
  ["an edit takes one away", type("product", "Cup")],
  ["revert", (player) => player.revert()],
  ["type after it", type("product", "Pot")],
  ["reset", (player) => player.reset()],
  ["type after that", type("product", "Pan")],
];

// About 50 steps in two forms: more than the default time on a busy machine.
it(
  "a form of composables alone does what the one with our fields does, at each step",
  { timeout: 30_000 },
  async () => {
    const ours = withOurFields();
    const own = withComposables();
    await flushPromises();
    expect(state(own)).toEqual(state(ours));
    // The errors that came and went with each step, so that two forms which say nothing do not pass.
    const said: Record<string, string> = {};
    let before: string[] = [];
    for (const [name, step] of STEPS) {
      for (const player of [ours, own]) {
        await step(player);
        await flushPromises();
        // Two forms in one page: the focus of the other one would leave this one later.
        (document.activeElement as HTMLElement).blur();
        await flushPromises();
      }
      expect({ step: name, ...state(own) }).toEqual({ step: name, ...state(ours) });
      const now = Object.entries(shown(own)).flatMap(([path, { error }]) =>
        error ? [`${path}: ${error.replace(/Value does not match.*/, "no shape")}`] : [],
      );
      const came = now.filter((one) => !before.includes(one)).map((one) => `+ ${one}`);
      const went = before.filter((one) => !now.includes(one)).map((one) => `- ${one}`);
      said[name] = [...came, ...went].join(" ");
      before = now;
    }
    expect(own.events()[0]).toHaveLength(1);
    expect(said).toMatchInlineSnapshot(`
    {
      "a choice": "",
      "a date": "",
      "a decimal": "- price: Must not be empty",
      "a list in it": "",
      "a number": "- pieces: At least one",
      "a number that is refused": "+ pieces: At least one - pieces: Must not be empty",
      "a row": "+ serials.0: Which number?",
      "a row that is an object": "+ contacts.0.name: Who?",
      "a shape": "- payment: no shape - payment.holder: Who holds the card?",
      "a tuple": "- size.0: Must not be empty",
      "an edit takes one away": "- product: Sold out",
      "an optional text": "",
      "and gone with the next letter": "- product: Which product?",
      "another": "+ contacts.1.name: Who?",
      "another shape": "+ payment: no shape + payment.bank: Which bank?",
      "empty a required text before any submit": "+ product: Which product?",
      "empty an optional text": "",
      "empty in the group": "+ billTo.company: Which company?",
      "empty it again: the error is back at once": "+ product: Which product?",
      "errors of the server": "+ product: Sold out + contacts.0.name: Unknown",
      "fill it": "- card: What should it say?",
      "fill the group": "- billTo.company: Which company?",
      "hide it": "",
      "inside an object": "- shipTo.city: Which city?",
      "its field": "- payment: no shape - payment.bank: Which bank?",
      "its other place": "- size.1: Must not be empty",
      "its row": "",
      "its text": "- contacts.1.name: Who?",
      "repair": "- product: Which product?",
      "repair the other": "- serials.0: Which number?",
      "reset": "",
      "revert": "- contacts.0.name: Unknown",
      "show a field": "+ card: What should it say?",
      "submit": "",
      "submit what is empty": "+ pieces: Must not be empty + price: Must not be empty + shipTo.city: Which city? + size.0: Must not be empty + size.1: Must not be empty + payment: no shape + payment.holder: Who holds the card?",
      "submit with an empty row": "",
      "submit with it": "",
      "switch a group on": "+ billTo.company: Which company?",
      "switch the group off": "- billTo.company: Which company?",
      "the first": "- serials.0: Which number?",
      "the first contact goes": "- contacts.0.name: Who?",
      "the first row goes, and the error moves": "+ serials.0: Which number? - serials.1: Which number?",
      "the first shape again, as it was": "",
      "the third": "- serials.2: Which number?",
      "three rows": "+ serials.2: Which number?",
      "two rows": "+ serials.1: Which number?",
      "type": "",
      "type after it": "",
      "type after that": "",
      "type in the one that moved": "",
      "type in the row that moved": "",
    }
  `);
  },
);
