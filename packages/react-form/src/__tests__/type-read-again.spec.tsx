import {
  serializeAnnotatedType,
  translateServed,
  type TAtscriptAnnotatedType,
  type TSerializedAnnotatedType,
} from "@atscript/typescript/utils";
import {
  createFormDef,
  deserializeServedType,
  resetMetaCache,
  type ClientFactory,
  type FormDef,
  type UiTranslate,
} from "@atscript/ui";
import { afterEach, describe, expect, it } from "vitest";
import {
  AsField,
  AsForm,
  AsFormRoot,
  AsLocaleProvider,
  createAsFormDef,
  useAsCustomField,
  useAsField,
  useAsForm,
  useAsFormDef,
  type AsComponentProps,
} from "../index";
import { ArrayButtonsForm, TwoFieldsForm } from "./fixtures/forms.as";
import { OrderAgain, OtherOrder } from "./fixtures/read-again-forms.as";
import { submit, types } from "./form-helpers";
import { button, click, control, field, render, type, unmountAll } from "./helpers";

afterEach(() => {
  unmountAll();
  resetMetaCache();
});

/** The type as a server sends it, every text of it with a mark for the language. */
function read(type: TAtscriptAnnotatedType, language = "", change?: (json: any) => void) {
  const json = serializeAnnotatedType(type);
  const { value } = translateServed(json, (word) => (language ? `${word} ${language}` : undefined));
  const body = structuredClone({ ...value, $i18n: {} }) as TSerializedAnnotatedType;
  change?.(body);
  return deserializeServedType(body);
}

const RECORD = {
  title: "a",
  owner: "",
  roles: ["boss"],
  place: { street: "" },
  lines: [{ note: "one" }, { note: "" }],
  extras: [{ address: "x" }],
  spot: [1, 2],
  contact: { number: "1" },
};

function Page({
  type: formType,
  dataKey = "orders/1",
}: {
  type: TAtscriptAnnotatedType;
  dataKey?: string | null;
}) {
  const { def, formData } = useAsFormDef(formType, {
    data: RECORD,
    dataKey: dataKey ?? undefined,
  });
  return (
    <AsForm
      def={def}
      formData={formData as { value: unknown }}
      types={types}
      defaultOpenSections
      trackChanges
    />
  );
}

const inputsOf = (root: Element) => [...root.querySelectorAll("input, select, details")];
const errorsOf = (root: Element) =>
  [...root.querySelectorAll(".as-error-slot[role=alert]")]
    .map((slot) => slot.textContent)
    .filter(Boolean);

describe("the type of the form is read again, in another language", () => {
  // WHY: the rows were replaced, and what the user had typed with them.
  it("keeps every input, the focus and what was typed, and shows the new texts", async () => {
    const { container, rerender } = await render(<Page type={read(OrderAgain)} />);
    const inputs = inputsOf(container);
    await type(control(container, "Title"), "abc");
    const title = document.activeElement as HTMLInputElement;
    title.setSelectionRange(1, 2);
    await rerender(<Page type={read(OrderAgain, "de")} />);
    expect(inputsOf(container)).toEqual(inputs);
    expect(document.activeElement).toBe(title);
    expect([title.value, title.selectionStart, title.selectionEnd]).toEqual(["abc", 1, 2]);
    expect(title.placeholder).toBe("A title de");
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
      expect(container.textContent).toContain(`${words} de`);
    }
    for (const words of ["Lines", "Add Line", "Note", "Extras", "Latitude", "Contact", "Send"]) {
      expect(container.textContent).toContain(`${words} de`);
    }
  });

  // WHY: what was typed for one server showed in the form of another one, a password too.
  it("starts with new data without a key, or with another one", async () => {
    for (const [first, next] of [
      [null, null],
      ["a/1", "b/1"],
      [null, "b/1"],
    ]) {
      const { container, rerender } = await render(
        <Page type={read(OrderAgain)} dataKey={first} />,
      );
      await type(control(container, "Title"), "typed");
      await type(control(container, "Title"), "");
      expect(errorsOf(container)).toEqual(["Title is needed"]);
      await rerender(<Page type={read(OrderAgain, "de")} dataKey={next} />);
      expect((control(container, "Title de") as HTMLInputElement).value).toBe("a");
      expect(errorsOf(container)).toEqual([]);
      unmountAll();
    }
  });

  // WHY: the fields counted as new ones, and showed no error until the next edit or submit.
  it("keeps the errors of a failed submit, in the new language, and follows the edits", async () => {
    const { container, rerender } = await render(<Page type={read(OrderAgain)} />);
    await submit(container.querySelector("form")!);
    expect(errorsOf(container)).toEqual(["Owner is needed", "Street is needed", "Note is needed"]);
    await rerender(<Page type={read(OrderAgain, "de")} />);
    expect(errorsOf(container)).toEqual([
      "Owner is needed de",
      "Street is needed de",
      "Note is needed de",
    ]);
    await type(control(container, "Street de"), "b");
    expect(errorsOf(container)).toEqual(["Owner is needed de", "Note is needed de"]);
  });

  // WHY: the union showed the variant of the data before.
  it("after its data was replaced shows the variant of that data", async () => {
    function Order({ of, value }: { of: TAtscriptAnnotatedType; value: object }) {
      const { def, formData } = useAsFormDef(of, { data: value, dataKey: "orders/1" });
      return <AsForm def={def} formData={formData as { value: unknown }} types={types} />;
    }
    const value = { ...RECORD, contact: { address: "x@y.z" } };
    const [first, again] = [read(OrderAgain), read(OrderAgain, "de")];
    const { container, rerender } = await render(<Order of={first} value={RECORD} />);
    await rerender(<Order of={first} value={value} />);
    await rerender(<Order of={again} value={value} />);
    const valuesOf = (name: string) =>
      [...container.querySelectorAll<HTMLInputElement>(`input[name=${name}]`)].map((c) => c.value);
    expect([valuesOf("number"), valuesOf("address")]).toEqual([[], ["x", "x@y.z"]]);
  });

  it("keeps a touched field of a layout of one's own", async () => {
    function Title({ def }: { def: FormDef }) {
      const { value, onChange, error, label } = useAsField<string>(def.fields[0]!);
      return (
        <p>
          <input value={value ?? ""} onChange={(event) => onChange(event.currentTarget.value)} />
          {`${label}: ${error}`}
        </p>
      );
    }
    function Own({ type: formType }: { type: TAtscriptAnnotatedType }) {
      const { def, formData } = useAsFormDef(formType, { data: RECORD, dataKey: 1 });
      return (
        <AsFormRoot
          form={useAsForm({ def, formData: formData as { value: unknown } })}
          types={types}
        >
          <Title def={def} />
          <AsField field={def.fields.at(-1)!} />
        </AsFormRoot>
      );
    }
    const { container, rerender } = await render(<Own type={read(OrderAgain)} />);
    await type(container.querySelector("input")!, "");
    expect(container.querySelector("p")!.textContent).toBe("Title: Title is needed");
    await rerender(<Own type={read(OrderAgain, "de")} />);
    expect(container.querySelector("p")!.textContent).toBe("Title de: Title is needed de");
  });

  it("adds and removes rows as before, in the new language", async () => {
    const { container, rerender } = await render(<Page type={read(OrderAgain)} />);
    await rerender(<Page type={read(OrderAgain, "de")} />);
    const notes = () => [...container.querySelectorAll("input[name=note]")];
    const [, second] = notes();
    await click(button(container, "Add Line de"));
    expect(notes()).toHaveLength(3);
    await click(container.querySelector(".as-field-remove-btn"));
    expect(notes()).toHaveLength(2);
    expect(notes()[0]).toBe(second);
  });
});

describe("the same form with an input changed, and another form", () => {
  const asked: string[] = [];
  const text = { kind: "", designType: "string", tags: [] };
  const clientFactory = ((url: string) => ({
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
  })) as unknown as ClientFactory;

  function defOf(formType: TAtscriptAnnotatedType, url: string): FormDef {
    const def = createFormDef(formType);
    const owner = def.fields.find(({ path }) => path === "owner")!;
    owner.valueHelpInfo = { url, targetField: "id" };
    return def;
  }

  async function renderOrder(def: FormDef, own: object = {}) {
    asked.length = 0;
    const formData = { value: structuredClone(RECORD) };
    const all = { ...types, ...own };
    const page = (now: FormDef) => (
      <AsForm def={now} formData={formData} types={all} clientFactory={clientFactory} />
    );
    const { container, rerender } = await render(page(def));
    return { container, readAgain: (next: FormDef) => rerender(page(next)) };
  }

  it("a picker reads its new dictionary, a number shows its new unit, and the rest stays", async () => {
    const { container, readAgain } = await renderOrder(defOf(read(OrderAgain), "/users"));
    await submit(container.querySelector("form")!);
    const title = control(container, "Title");
    title.focus();
    const inPounds = (json: any) => (json.type.props.weight.metadata["db.unit"] = "lb");
    await readAgain(defOf(read(OrderAgain, "de", inPounds), "/de/users"));
    expect(asked).toEqual(["/users", "/de/users"]);
    expect(document.activeElement).toBe(title);
    expect(field(container, "Weight de").textContent).toContain("lb");
    // It is no new field to the form: a submit has judged it.
    expect(errorsOf(container)).toContain("Owner is needed de");
    await readAgain(defOf(read(OrderAgain, "fr", inPounds), "/de/users"));
    expect(asked).toHaveLength(2);
  });

  // WHY: a multiselect holds a list, and counted as a section: new options replaced every field.
  it("a multiselect offers its new options, and the rest stays", async () => {
    const { container, readAgain } = await renderOrder(defOf(read(OrderAgain), "/users"));
    const title = control(container, "Title");
    const chips = () =>
      [...container.querySelectorAll(".as-multi-select-chip-label")].map((el) => el.textContent);
    expect(chips()).toEqual(["Boss"]);
    const withChief = read(OrderAgain, "de", (json) => {
      json.type.props.roles.metadata["ui.form.options"] = [{ label: "Chief", value: "boss" }];
    });
    await readAgain(defOf(withChief, "/users"));
    expect(control(container, "Title de")).toBe(title);
    expect(chips()).toEqual(["Chief"]);
  });

  it("the buttons of an array say what the new texts say", async () => {
    const value = { words: ["a"], people: [], codes: [], notes: [] };
    const page = (language: string) => (
      <AsForm
        def={createFormDef(read(ArrayButtonsForm, language))}
        formData={formData}
        types={types}
      />
    );
    const formData = { value };
    const { container, rerender } = await render(page("de"));
    const remove = button(container, "Remove word de");
    await rerender(page("fr"));
    expect(button(container, "Remove word fr")).toBe(remove);
    expect(button(container, "New word fr")).toBeDefined();
  });

  // WHY: a def made at every render rendered every control, and took the error of its own rule.
  it("a def made again of the same type renders no control again, and keeps every error", async () => {
    let renders = 0;
    function Text({ path, value, onChange, error }: AsComponentProps<string>) {
      renders++;
      const own = useAsCustomField<string>({
        path,
        value: value ?? "",
        onChange,
        rules: [(now) => path !== "title" || now.length > 3 || "Too short"],
      });
      return <p data-path={path}>{`${error} / ${own.error}`}</p>;
    }
    const { container, readAgain } = await renderOrder(createFormDef(OrderAgain), { text: Text });
    await submit(container.querySelector("form")!);
    const title = container.querySelector("[data-path=title]")!;
    expect(title.textContent).toBe("Too short / Too short");
    renders = 0;
    await readAgain(createFormDef(OrderAgain));
    expect(title.textContent).toBe("Too short / Too short");
    expect(renders).toBe(0);
  });

  it("another form gets fields of its own, without the errors of the last one", async () => {
    const { container, readAgain } = await renderOrder(defOf(read(OrderAgain), "/users"));
    const title = control(container, "Title");
    await submit(container.querySelector("form")!);
    await readAgain(defOf(read(OtherOrder), "/teams"));
    expect(control(container, "Title")).not.toBe(title);
    expect(errorsOf(container)).toEqual([]);
    expect(asked).toEqual(["/users", "/teams"]);
  });
});

it("the errors shown follow the app's locale, with nothing typed in between", async () => {
  const german: Record<string, string> = { "First is required": "Erstes fehlt" };
  const translate: UiTranslate = (id, _params, locale) =>
    locale === "de" ? german[id] : undefined;
  const { def, formData } = createAsFormDef(TwoFieldsForm);
  const errors = { second: "First is required" };
  const page = (locale: string) => (
    <AsLocaleProvider locale={locale} translate={translate}>
      <AsForm def={def} formData={formData} types={types} errors={errors} />
    </AsLocaleProvider>
  );
  const { container, rerender } = await render(page("en"));
  await submit(container.querySelector("form")!);
  expect(errorsOf(container)).toEqual(["First is required", "First is required"]);
  await rerender(page("de"));
  // The second is the server's.
  expect(errorsOf(container)).toEqual(["Erstes fehlt", "First is required"]);
  await rerender(page("en"));
  expect(errorsOf(container)).toEqual(["First is required", "First is required"]);
});
