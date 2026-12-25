import { useLayoutEffect, type ReactNode } from "react";
import type { FormFieldDef } from "@atscript/ui";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  AsField,
  AsFieldScope,
  AsFormRoot,
  AsLocaleProvider,
  createAsFormDef,
  fieldOf,
  useAsArray,
  useAsCustomField,
  useAsField,
  useAsForm,
  useAsFormContext,
  useAsFormDef,
  useAsFormState,
  useAsTextInput,
  useAsTuple,
  useAsUnion,
} from "../index";
import { CustomForm, ListsForm, PickersForm, TeamForm, TwoFieldsForm } from "./fixtures/forms.as";
import { types } from "./form-helpers";
import { button, click, input, render, settle } from "./helpers";

afterEach(() => vi.restoreAllMocks());
const complaints = () => {
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  return () => error.mock.calls.map((call) => String(call[0])).join("\n");
};
/** What a render throws, which React hands to `window`. */
async function thrownBy(node: ReactNode): Promise<string> {
  complaints();
  const thrown: string[] = [];
  const listen = (event: ErrorEvent) => {
    event.preventDefault();
    thrown.push((event.error as Error).message);
  };
  window.addEventListener("error", listen);
  try {
    await render(node);
  } catch (error) {
    thrown.push((error as Error).message);
  }
  window.removeEventListener("error", listen);
  return thrown[0] ?? "";
}

function Text({ field, name }: { field: FormFieldDef<string>; name: string }) {
  const { value, onChange } = useAsField(field);
  return <input data-name={name} {...useAsTextInput(value, onChange).inputProps} />;
}
const text = (root: ParentNode, name: string) =>
  root.querySelector<HTMLInputElement>(`[data-name="${name}"]`)!;

describe("a form of hooks alone", () => {
  it("has the rows of an array by its position", async () => {
    const { def, formData } = createAsFormDef(ListsForm);
    formData.value.words = ["a", "b"];
    function Words() {
      const words = fieldOf(def, "words");
      const { position } = useAsField(words);
      const { rows, addItem } = useAsArray(words, { position });
      return (
        <AsFieldScope position={position}>
          {rows.map((row) => (
            <Text key={row.key} field={row.field as FormFieldDef<string>} name={`${row.index}`} />
          ))}
          <button onClick={() => addItem()}>more</button>
        </AsFieldScope>
      );
    }
    function Page() {
      return (
        <AsFormRoot form={useAsForm({ def, formData })}>
          <Words />
        </AsFormRoot>
      );
    }
    const { container } = await render(<Page />);
    expect(text(container, "1").value).toBe("b");
    await click(button(container, "more"));
    input(text(container, "2"), "c");
    expect(formData.value.words).toEqual(["a", "b", "c"]);
  });

  it("switches the variant of a union, and fills a tuple, by their positions", async () => {
    const { def, formData } = createAsFormDef(ListsForm);
    formData.value.reference = "abc";
    function Reference() {
      const field = fieldOf(def, "reference");
      const { value, position } = useAsField(field, { followValue: true });
      const { variants, currentIndex, changeVariant } = useAsUnion(field, { position });
      const place = fieldOf(def, "place");
      const tuple = useAsTuple(place, { position: useAsField(place).position });
      return (
        <>
          <p>{`${currentIndex} of ${variants.length}: ${String(value)}`}</p>
          <button onClick={() => changeVariant(1)}>number</button>
          <button onClick={tuple.fillMissing}>{tuple.isEmpty ? "place" : "placed"}</button>
        </>
      );
    }
    function Page() {
      return (
        <AsFormRoot form={useAsForm({ def, formData })}>
          <Reference />
        </AsFormRoot>
      );
    }
    const { container } = await render(<Page />);
    expect(container.querySelector("p")!.textContent).toBe("0 of 2: abc");
    await click(button(container, "number"));
    expect(container.querySelector("p")!.textContent).toBe("1 of 2: undefined");
    await click(button(container, "place"));
    expect(formData.value.place).toHaveLength(2);
    expect(button(container, "placed")).toBeDefined();
  });

  const wrong = {
    words: function useAsArrayAlone({ field }: { field: FormFieldDef }) {
      return useAsArray(field).rows.length;
    },
    place: function useAsTupleAlone({ field }: { field: FormFieldDef }) {
      return useAsTuple(field).positions.length;
    },
    reference: function useAsUnionAlone({ field }: { field: FormFieldDef }) {
      return useAsUnion(field).variants.length;
    },
  };
  it.each(["words", "place", "reference"] as const)(
    "says so when the hook for %s is not at the position of the field",
    async (name) => {
      const { def, formData } = createAsFormDef(ListsForm);
      const Wrong = wrong[name];
      function Page() {
        return (
          <AsFormRoot form={useAsForm({ def, formData })}>
            <Wrong field={fieldOf(def, name)} />
          </AsFormRoot>
        );
      }
      expect(await thrownBy(<Page />)).toMatch(
        `needs the position of the field "${name}", and is at ""`,
      );
    },
  );

  it("renders an object or an array once, not at every key inside it", async () => {
    const { def, formData } = createAsFormDef(ListsForm);
    formData.value.words = ["a"];
    const renders = vi.fn();
    const words = fieldOf(def, "words");
    function Words({ follow }: { follow?: true }) {
      const { value, position } = useAsField(words, { followValue: follow ?? false });
      const { rows } = useAsArray(words, { position });
      renders(follow, value?.[0]);
      return (
        <AsFieldScope position={position}>
          {!follow && <Text field={rows[0]!.field as FormFieldDef<string>} name={rows[0]!.key} />}
        </AsFieldScope>
      );
    }
    function Page() {
      return (
        <AsFormRoot form={useAsForm({ def, formData })}>
          <Words />
          <Words follow />
        </AsFormRoot>
      );
    }
    const { container } = await render(<Page />);
    renders.mockClear();
    input(container.querySelector("input")!, "ab");
    await settle();
    expect(renders.mock.calls).toEqual([[true, "ab"]]);
  });

  it("says so when the value that is not followed is read", async () => {
    const said = complaints();
    const { def, formData } = createAsFormDef(PickersForm);
    function Fruit() {
      const { value } = useAsField(fieldOf(def, "fruit"));
      return value?.join();
    }
    function Page() {
      return (
        <AsFormRoot form={useAsForm({ def, formData })}>
          <Fruit />
        </AsFormRoot>
      );
    }
    await render(<Page />);
    expect(said()).toContain("`useAsField(field, { followValue: true })`");
  });
});

describe("clear errors", () => {
  it("for a field the form does not have", async () => {
    const { def, formData } = createAsFormDef(TwoFieldsForm);
    function Missing() {
      return useAsField(def.fields.find((field) => field.name === "third")!).label;
    }
    function Page() {
      return (
        <AsFormRoot form={useAsForm({ def, formData })}>
          <Missing />
        </AsFormRoot>
      );
    }
    expect(await thrownBy(<Page />)).toContain("useAsField got no field");
  });

  it("for useAsCustomField outside a form", async () => {
    function Rule() {
      return useAsCustomField({ path: "a", value: "", onChange: () => {} }).error;
    }
    expect(await thrownBy(<Rule />)).toBe(
      "[atscript-ui] useAsCustomField works inside <AsForm> or <AsFormRoot> only.",
    );
  });
});

describe("the state of a form", () => {
  // WHY: asked of the handle while rendering, the React Compiler keeps the first answer.
  it("says which paths differ and what the patch is, as it changes", async () => {
    const { def, formData } = createAsFormDef(TwoFieldsForm);
    formData.value.first = "a";
    function Changes() {
      const { isDirtyPath, getPatch } = useAsFormState();
      const first = useAsFormState((state) => state.isDirtyPath("first"));
      return (
        <p>{`${isDirtyPath("first")} ${first} ${isDirtyPath("second")} ${JSON.stringify(getPatch())}`}</p>
      );
    }
    function Page() {
      return (
        <AsFormRoot form={useAsForm({ def, formData, trackChanges: true })}>
          <Text field={fieldOf(def, "first")} name="first" />
          <Changes />
        </AsFormRoot>
      );
    }
    const { container } = await render(<Page />);
    const said = () => container.querySelector("p")!.textContent;
    expect(said()).toBe("false false false {}");
    input(text(container, "first"), "b");
    await settle();
    expect(said()).toBe('true true false {"first":"b"}');
    input(text(container, "first"), "bc");
    await settle();
    expect(said()).toBe('true true false {"first":"bc"}');
  });
});

describe("useAsForm", () => {
  it("calls the onSubmit of the same render from a layout effect inside the form", async () => {
    const { def, formData } = createAsFormDef(TwoFieldsForm);
    formData.value.first = "a";
    const submitted = vi.fn();
    function SubmitAtOnce({ round }: { round: number }) {
      const { submit } = useAsFormContext();
      useLayoutEffect(() => void submit(), [submit, round]);
      return null;
    }
    function Page({ round }: { round: number }) {
      const form = useAsForm({ def, formData, onSubmit: () => submitted(round) });
      return (
        <AsFormRoot form={form}>
          <SubmitAtOnce round={round} />
        </AsFormRoot>
      );
    }
    const { rerender } = await render(<Page round={1} />);
    await rerender(<Page round={2} />);
    expect(submitted.mock.calls).toEqual([[1], [2]]);
  });
});

describe("useAsFormDef", () => {
  it("makes the definition and the data again for another type", async () => {
    function Page({ type }: { type: typeof TwoFieldsForm | typeof TeamForm }) {
      const { def, formData } = useAsFormDef<typeof TwoFieldsForm | typeof TeamForm>(type);
      return `${def.fields.map((field) => field.name).join()} ${Object.keys(formData.value).join()}`;
    }
    const { container, rerender } = await render(<Page type={TwoFieldsForm} />);
    expect(container.textContent).toBe("first,second first,second");
    await rerender(<Page type={TeamForm} />);
    expect(container.textContent).toBe("members members");
  });
});

describe("in development", () => {
  it("says when formData, def or errors are others at every render, and not for a change", async () => {
    const said = complaints();
    const { def, formData } = createAsFormDef(TwoFieldsForm);
    // As an app without the React Compiler renders `formData={{ … }}`.
    const Page = (props: { formData?: typeof formData; errors?: Record<string, string> }) => (
      <AsFormRoot form={useAsForm({ def, formData, ...props })} />
    );
    const page = () => (
      <Page formData={{ value: { first: "", second: "" } }} errors={{ first: "Taken" }} />
    );
    const { rerender } = await render(<Page />);
    await rerender(page());
    await rerender(<Page />);
    await rerender(<Page />);
    expect(said()).toBe("");
    for (let i = 0; i < 4; i++) await rerender(page());
    expect(said()).toContain("`formData` is another object at every render");
    expect(said()).toContain("`errors` is another object at every render");
    expect(said()).not.toContain("`def` is another");
  });

  it("says when `translate` is another function at every render", async () => {
    const said = complaints();
    const { rerender } = await render(<AsLocaleProvider translate={() => undefined} />);
    for (let i = 0; i < 2; i++) await rerender(<AsLocaleProvider translate={() => undefined} />);
    expect(said()).toBe("");
    await rerender(<AsLocaleProvider translate={() => undefined} />);
    expect(said()).toContain("`translate` of <AsLocaleProvider> is another function");
  });

  it("refuses frozen data", async () => {
    const { def } = createAsFormDef(TwoFieldsForm);
    const formData = { value: Object.freeze({ first: "a", second: "" }) };
    function Page() {
      return <AsFormRoot form={useAsForm({ def, formData })} />;
    }
    expect(await thrownBy(<Page />)).toContain("The form's data is frozen");
  });

  it("says when one form is on the page twice, and not when it moves", async () => {
    const said = complaints();
    const { def, formData } = createAsFormDef(TwoFieldsForm);
    function Page({ at }: { at: string[] }) {
      const form = useAsForm({ def, formData });
      return at.map((place) => <AsFormRoot key={place} form={form} />);
    }
    const { rerender } = await render(<Page at={["a"]} />);
    await rerender(<Page at={["b"]} />);
    expect(said()).toBe("");
    await rerender(<Page at={["b", "c"]} />);
    expect(said()).toContain("One form is on the page twice");
  });
});

describe("a component the maps do not have", () => {
  const Stars = ({ field }: { field: FormFieldDef }) => <i>{String(useAsField(field).value)}</i>;

  it("is reported by <AsField>, and not to an app that renders the field itself", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { def, formData } = createAsFormDef(CustomForm);
    const unknown = fieldOf(def, "unknown")!;
    function Page({ ours }: { ours: boolean }) {
      const form = useAsForm({ def, formData });
      return (
        <AsFormRoot form={form} types={ours ? types : undefined}>
          {ours ? <AsField field={unknown} /> : <Stars field={unknown} />}
        </AsFormRoot>
      );
    }
    await render(<Page ours={false} />);
    expect(warn).not.toHaveBeenCalled();
    await render(<Page ours />);
    expect(warn.mock.calls).toEqual([[expect.stringContaining('component "nobody" is not in')]]);
    warn.mockRestore();
  });
});
