import {
  deserializeAnnotatedType,
  serializeAnnotatedType,
  translateServed,
  type TAtscriptAnnotatedType,
  type TSerializedAnnotatedType,
} from "@atscript/typescript/utils";
import {
  createFormDef,
  deserializeServedType,
  resetDefaultClientFactory,
  resetMetaCache,
  setDefaultClientFactory,
  type FormDef,
} from "@atscript/ui";
import { enableAutoUnmount, flushPromises, mount } from "@vue/test-utils";
import { afterEach, describe, expect, it } from "vitest";
import { defineComponent, h, nextTick, reactive, ref } from "vue";
import AsForm from "../components/as-form.vue";
import { createDefaultTypes } from "../composables/create-default-types";
import { useAsField } from "../composables/use-as-field";
import { OrderAgain, OtherOrder } from "./fixtures/read-again-forms.as";
import { fieldOf, pickVariant } from "./helpers";

const asked: string[] = [];
const text = { kind: "", designType: "string", tags: [] };

function answerDictionaries() {
  asked.length = 0;
  setDefaultClientFactory(((url: string) => ({
    meta: async () => {
      asked.push(url);
      return {
        searchable: false,
        primaryKeys: ["id"],
        fields: { id: {} },
        type: {
          $v: 2,
          metadata: {},
          type: {
            kind: "object",
            tags: [],
            propsPatterns: [],
            props: { id: { metadata: { "meta.id": true }, type: text } },
          },
        },
      };
    },
    query: async () => [{ id: url }],
    invalidateMeta: () => {},
  })) as never);
}

afterEach(() => {
  resetMetaCache();
  resetDefaultClientFactory();
  document.body.innerHTML = "";
});
enableAutoUnmount(afterEach);

/** The type as a server sends it, every text of it with a mark for the language. */
function read(type: TAtscriptAnnotatedType, language = "", change?: (json: any) => void) {
  const json = serializeAnnotatedType(type);
  const { value } = translateServed(json, (word) => (language ? `${word} ${language}` : undefined));
  const body = structuredClone({ ...value, $i18n: {} }) as TSerializedAnnotatedType;
  change?.(body);
  return deserializeServedType(body);
}

function defOf(type: TAtscriptAnnotatedType, url = "/users"): FormDef {
  const def = createFormDef(type);
  const owner = def.fields.find((field) => field.path === "owner")!;
  owner.valueHelpInfo = { url, targetField: "id" };
  return def;
}

const RECORD = () => ({
  title: "a",
  owner: "",
  roles: ["boss"],
  place: { street: "" },
  lines: [{ note: "one" }, { note: "" }],
  extras: [{ address: "x" }],
  spot: [1, 2],
  contact: { number: "1" },
});

async function mountOrder(
  def: FormDef,
  value: Record<string, unknown> = RECORD(),
  types: Record<string, unknown> = {},
) {
  answerDictionaries();
  const formData = reactive({ value }) as { value: any };
  const wrapper = mount(AsForm as any, {
    props: {
      def,
      formData,
      types: { ...createDefaultTypes(), ...types },
      defaultOpenSections: true,
    },
    attachTo: document.body,
  });
  await flushPromises();
  const readAgain = async (next: FormDef) => {
    await wrapper.setProps({ def: next });
    await flushPromises();
  };
  const input = (label: string) => fieldOf(wrapper, label).find<HTMLInputElement>("input").element;
  return { wrapper, formData, readAgain, input };
}

const errorsOf = (wrapper: ReturnType<typeof mount>) =>
  wrapper
    .findAll(".as-error-slot[role=alert]")
    .map((slot) => slot.text())
    .filter(Boolean);

describe("the type of the form is read again, in another language", () => {
  // WHY: every input was replaced (0.1.239): the focus went, and with it what was being typed.
  it("keeps every input, the focus and the caret, and shows the new texts", async () => {
    const { wrapper, readAgain, input } = await mountOrder(defOf(read(OrderAgain)));
    const inputs = wrapper.findAll("input, select, details").map((el) => el.element);
    const title = input("Title");
    title.focus();
    await fieldOf(wrapper, "Title").find("input").setValue("abc");
    title.setSelectionRange(1, 2);

    await readAgain(defOf(read(OrderAgain, "de")));

    expect(wrapper.findAll("input, select, details").map((el) => el.element)).toEqual(inputs);
    expect(document.activeElement).toBe(title);
    expect([title.selectionStart, title.selectionEnd]).toEqual([1, 2]);
    expect(title.placeholder).toBe("A title de");
    const shown = wrapper.text();
    for (const words of [
      "Title",
      "Short",
      "Status",
      "Open",
      "Owner",
      "Weight",
      "Place",
      "Street",
    ]) {
      expect(shown).toContain(`${words} de`);
    }
    for (const words of ["Lines", "Add Line", "Note", "Extras", "Latitude", "Longitude"]) {
      expect(shown).toContain(`${words} de`);
    }
    for (const words of ["Contact", "Number", "Send"]) expect(shown).toContain(`${words} de`);
    // Not one text of the old language is left.
    const labels = wrapper.findAll("label, legend, h3, h4, option, button").map((el) => el.text());
    expect(
      labels.filter((label) => /^(Title|Status|Note|Street|Open|Mail|Call)\b(?!.*de)/.test(label)),
    ).toEqual([]);
  });

  // WHY: the fields counted as new ones, and showed no error until the next edit or submit.
  it("keeps the errors of a failed submit, in the new language, and follows the edits", async () => {
    const { wrapper, formData, readAgain, input } = await mountOrder(defOf(read(OrderAgain)));
    await wrapper.find("form").trigger("submit");
    await nextTick();
    expect(errorsOf(wrapper)).toEqual(["Owner is needed", "Street is needed", "Note is needed"]);

    await readAgain(defOf(read(OrderAgain, "de")));
    expect(errorsOf(wrapper)).toEqual([
      "Owner is needed de",
      "Street is needed de",
      "Note is needed de",
    ]);
    await fieldOf(wrapper, "Street de").find("input").setValue("b");
    expect(errorsOf(wrapper)).toEqual(["Owner is needed de", "Note is needed de"]);
    expect(formData.value.place.street).toBe("b");
    await fieldOf(wrapper, "Title de").find("input").setValue("");
    expect(errorsOf(wrapper)).toContain("Title is needed de");
    expect(input("Title de").getAttribute("aria-invalid")).toBe("true");
  });

  it("keeps a field touched, and an error the app set", async () => {
    const { wrapper, readAgain, input } = await mountOrder(defOf(read(OrderAgain)));
    const title = fieldOf(wrapper, "Title").find("input");
    await title.setValue("");
    expect(errorsOf(wrapper)).toEqual(["Title is needed"]);
    (wrapper.vm as any).setErrors({ "place.street": "Taken" });
    await nextTick();
    await readAgain(defOf(read(OrderAgain, "de")));
    expect(errorsOf(wrapper)).toEqual(["Title is needed de", "Taken"]);
    expect(input("Title de")).toBe(title.element);
  });

  it("keeps the rows, the variants and what they hold, and adds new ones in the new language", async () => {
    const { wrapper, formData, readAgain } = await mountOrder(defOf(read(OrderAgain)));
    await pickVariant(wrapper.findAll("details").at(-1)! as never, "Mail");
    const notes = wrapper.findAll("input[name=note]").map((el) => el.element);
    await readAgain(defOf(read(OrderAgain, "de")));
    expect(wrapper.findAll("input[name=note]").map((el) => el.element)).toEqual(notes);
    expect(wrapper.findAll("input[name=address]")).toHaveLength(2);
    // Back to the variant it was left with.
    await pickVariant(wrapper.findAll("details").at(-1)! as never, "Call de");
    expect(formData.value.contact).toEqual({ number: "1" });

    const add = (label: string) =>
      wrapper.findAll(".as-array-add-btn").find((button) => button.text() === label)!;
    await add("Add Line de").trigger("click");
    expect(formData.value.lines).toHaveLength(3);
    expect(wrapper.findAll("input[name=note]")).toHaveLength(3);
    const removed = wrapper.findAll(".as-field-remove-btn")[0]!;
    await removed.trigger("click");
    expect(formData.value.lines).toHaveLength(2);
    expect(wrapper.findAll("input[name=note]").map((el) => el.element)[0]).toBe(notes[1]);
  });

  it("holds the def in a deep ref too", async () => {
    const { wrapper, readAgain } = await mountOrder(ref(defOf(read(OrderAgain))).value as FormDef);
    const inputs = wrapper.findAll("input").map((el) => el.element);
    await readAgain(ref(defOf(read(OrderAgain, "de"))).value as FormDef);
    expect(wrapper.findAll("input").map((el) => el.element)).toEqual(inputs);
    expect(wrapper.text()).toContain("Title de");
  });
});

describe("the same form with an input changed", () => {
  it("a picker reads its new dictionary, and the rest of the form stays", async () => {
    const { wrapper, readAgain, input } = await mountOrder(defOf(read(OrderAgain)));
    await wrapper.find("form").trigger("submit");
    await nextTick();
    expect(asked).toEqual(["/users"]);
    const [title, owner] = [input("Title"), input("Owner")];
    title.focus();
    await readAgain(defOf(read(OrderAgain, "de"), "/de/users"));
    expect(asked).toEqual(["/users", "/de/users"]);
    expect(document.activeElement).toBe(title);
    expect(input("Title de")).toBe(title);
    expect(input("Owner de")).not.toBe(owner);
    // It is no new field to the form: a submit has judged it.
    expect(errorsOf(wrapper)).toContain("Owner is needed de");
    // Read once more without a change: nothing is asked.
    const now = input("Owner de");
    await readAgain(defOf(read(OrderAgain, "fr"), "/de/users"));
    expect(asked).toHaveLength(2);
    expect(input("Owner fr")).toBe(now);
  });

  // WHY: a multiselect holds a list, and counted as a section: new options replaced every field.
  it("a multiselect offers its new options", async () => {
    const { wrapper, readAgain, input } = await mountOrder(defOf(read(OrderAgain)));
    const title = input("Title");
    title.focus();
    const chips = () => wrapper.findAll(".as-multi-select-chip-label").map((chip) => chip.text());
    expect(chips()).toEqual(["Boss"]);
    const withChief = read(OrderAgain, "de", (json) => {
      json.type.props.roles.metadata["ui.form.options"] = [
        { label: "Chief", value: "boss" },
        { label: "Guest", value: "guest" },
      ];
    });
    await readAgain(defOf(withChief));
    expect(input("Title de")).toBe(title);
    expect(document.activeElement).toBe(title);
    expect(chips()).toEqual(["Chief"]);
  });

  it("a number shows its new unit", async () => {
    const { wrapper, readAgain, input } = await mountOrder(defOf(read(OrderAgain)));
    const title = input("Title");
    expect(fieldOf(wrapper, "Weight").text()).toContain("kg");
    const inPounds = read(OrderAgain, "", (json) => {
      json.type.props.weight.metadata["db.unit"] = "lb";
    });
    await readAgain(defOf(inPounds));
    expect(fieldOf(wrapper, "Weight").text()).toContain("lb");
    expect(fieldOf(wrapper, "Weight").text()).not.toContain("kg");
    expect(input("Title")).toBe(title);
  });
});

describe("a def made again", () => {
  /** A text input with a rule of its own; `renders` counts the renders by path. */
  function controlWithRule() {
    const renders: string[] = [];
    const refused = ref("Too short");
    const Text = defineComponent({
      props: ["model", "path", "error", "field"],
      setup(props: any) {
        const own = useAsField({
          path: () => props.path,
          getValue: () => props.model.value,
          setValue: (value) => (props.model.value = value),
          rules: [
            (value) => props.path !== "title" || (value ?? "").length > 3 || `${refused.value}!`,
          ],
        });
        return () => {
          renders.push(props.path);
          return h("p", { class: "own", "data-path": props.path }, [
            h("input", {
              value: props.model.value,
              onInput: (event: any) => (props.model.value = event.target.value),
            }),
            `${props.error} / ${own.error.value}`,
          ]);
        };
      },
    });
    return { Text, renders, refused };
  }
  const own = (wrapper: ReturnType<typeof mount>, path = "title") =>
    wrapper.find(`.own[data-path="${path}"]`);

  // WHY: with the def made in the template, the form refused and said no reason: what a control's
  // own rule had said was cleared with the next render of the page.
  it("of the same type keeps the error of a control's own rule", async () => {
    const { Text } = controlWithRule();
    const { wrapper, readAgain } = await mountOrder(createFormDef(OrderAgain), RECORD(), {
      text: Text,
    });
    await wrapper.find("form").trigger("submit");
    await flushPromises();
    expect(own(wrapper).text()).toBe("Too short! / Too short!");
    await readAgain(createFormDef(OrderAgain));
    expect(own(wrapper).text()).toBe("Too short! / Too short!");
    await own(wrapper).find("input").setValue("abcd");
    expect(own(wrapper).text()).toBe("undefined / undefined");
  });

  it("in another language words that error anew, and drops the one that holds no more", async () => {
    const { Text, refused } = controlWithRule();
    const { wrapper, readAgain } = await mountOrder(defOf(read(OrderAgain)), RECORD(), {
      text: Text,
    });
    await wrapper.find("form").trigger("submit");
    await flushPromises();
    refused.value = "Zu kurz";
    await readAgain(defOf(read(OrderAgain, "de")));
    expect(own(wrapper).text()).toBe("Zu kurz! / Zu kurz!");
    expect(own(wrapper, "place.street").text()).toBe("Street is needed de / Street is needed de");
    await own(wrapper).find("input").setValue("");
    expect(own(wrapper).text()).toBe("Title is needed de / Zu kurz!");
    await own(wrapper).find("input").setValue("abcd");
    await readAgain(defOf(read(OrderAgain, "fr")));
    expect(own(wrapper).text()).toBe("undefined / undefined");
  });

  // WHY: a page that makes the def in its template rendered every control with each of its renders.
  it("of the same type renders no control again, but one that is another now", async () => {
    const { Text, renders } = controlWithRule();
    const make = (metaFields?: Record<string, { readOnly?: boolean }>) =>
      createFormDef(OrderAgain, { mode: "edit", metaFields });
    const { readAgain } = await mountOrder(make(), RECORD(), { text: Text });
    renders.length = 0;
    await readAgain(make());
    await readAgain(make());
    expect(renders).toEqual([]);
    await readAgain(make({ title: { readOnly: true } }));
    expect(new Set(renders)).toEqual(new Set(["title"]));
  });

  // WHY: an array the server locks for this user kept its "Add" button.
  it("with other options locks an array", async () => {
    const { wrapper, readAgain } = await mountOrder(createFormDef(OrderAgain));
    const adds = () => wrapper.findAll(".as-array-add-btn").map((button) => button.text());
    expect(adds()).toContain("Add Line");
    await readAgain(createFormDef(OrderAgain, { metaFields: { lines: { readOnly: true } } }));
    const add = wrapper.findAll(".as-array-add-btn").find((b) => b.text() === "Add Line");
    expect(!add || "disabled" in add.attributes()).toBe(true);
  });

  // WHY: a union picks its variant when it mounts, and the errors were about the last record.
  it("that comes with other data is a form of another record", async () => {
    const { wrapper } = await mountOrder(defOf(read(OrderAgain)));
    await wrapper.find("form").trigger("submit");
    await nextTick();
    expect(errorsOf(wrapper)).toHaveLength(3);
    const value = { ...RECORD(), contact: { address: "x@y.z" } };
    await wrapper.setProps({
      def: defOf(read(OrderAgain, "de")),
      formData: reactive({ value }),
    } as any);
    await flushPromises();
    expect(errorsOf(wrapper)).toEqual([]);
    const addresses = wrapper.findAll<HTMLInputElement>("input[name=address]");
    expect(addresses.map((input) => input.element.value)).toEqual(["x", "x@y.z"]);
  });

  // WHY: the union showed the variant of the data before.
  it("after its data was replaced shows the variant of that data", async () => {
    const { wrapper, formData, readAgain } = await mountOrder(defOf(read(OrderAgain)));
    const title = () => wrapper.find("input[name=title]").element;
    const before = title();
    formData.value = RECORD();
    await nextTick();
    await readAgain(defOf(read(OrderAgain, "de")));
    expect(title()).toBe(before);
    formData.value = { ...RECORD(), contact: { address: "x@y.z" } };
    await nextTick();
    await readAgain(defOf(read(OrderAgain)));
    const valuesOf = (name: string) =>
      wrapper
        .findAll<HTMLInputElement>(`input[name=${name}]`)
        .map((control) => control.element.value);
    expect([valuesOf("number"), valuesOf("address")]).toEqual([[], ["x", "x@y.z"]]);
  });
});

describe("another form", () => {
  it("gets fields of its own, without the errors of the last one", async () => {
    const { wrapper, readAgain, input } = await mountOrder(defOf(read(OrderAgain)));
    const title = input("Title");
    await wrapper.find("form").trigger("submit");
    await nextTick();
    await readAgain(defOf(read(OtherOrder), "/teams"));
    expect(input("Title")).not.toBe(title);
    expect(errorsOf(wrapper)).toEqual([]);
    expect(asked).toEqual(["/users", "/teams"]);
  });

  it("is one with other fields, too, or without a name", async () => {
    const { readAgain, input } = await mountOrder(defOf(read(OrderAgain)));
    let last = input("Title");
    const isNew = () => {
      const now = input("Title");
      const other = now !== last;
      last = now;
      return other;
    };
    await readAgain(defOf(read(OrderAgain, "", (json) => delete json.type.props.status)));
    expect(isNew()).toBe(true);
    const unnamed = (change?: (json: any) => void) =>
      defOf(
        read(OtherOrder, "", (json) => {
          delete json.id;
          change?.(json);
        }),
      );
    await readAgain(unnamed());
    expect(isNew()).toBe(true);
    await readAgain(unnamed((json) => (json.type.props.owner.metadata["meta.label"] = "Boss")));
    expect(isNew()).toBe(false);
    await readAgain(
      unnamed((json) => (json.type.props.title.metadata["ui.form.type"] = "password")),
    );
    expect(isNew()).toBe(true);
  });
});

it("a compiled type and the served one of it are the same form", async () => {
  const { readAgain, input } = await mountOrder(defOf(OrderAgain));
  const title = input("Title");
  await readAgain(defOf(deserializeAnnotatedType(serializeAnnotatedType(OrderAgain))));
  expect(input("Title")).toBe(title);
});
