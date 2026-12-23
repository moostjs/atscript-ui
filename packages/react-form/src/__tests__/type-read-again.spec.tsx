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
} from "@atscript/ui";
import { afterEach, describe, expect, it } from "vitest";
import { AsField, AsForm, AsFormRoot, useAsField, useAsForm, useAsFormDef } from "../index";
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
  place: { street: "" },
  lines: [{ note: "one" }, { note: "" }],
  extras: [{ address: "x" }],
  spot: [1, 2],
  contact: { number: "1" },
};

function Page({ type: formType }: { type: TAtscriptAnnotatedType }) {
  const { def, formData } = useAsFormDef(formType, { value: RECORD });
  return (
    <AsForm
      def={def}
      formData={formData as object}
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
      const { def, formData } = useAsFormDef(formType, { value: RECORD });
      return (
        <AsFormRoot form={useAsForm({ def, formData: formData as object })} types={types}>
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

  async function renderOrder(def: FormDef) {
    asked.length = 0;
    const formData = { value: structuredClone(RECORD) };
    const page = (now: FormDef) => (
      <AsForm def={now} formData={formData} types={types} clientFactory={clientFactory} />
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
