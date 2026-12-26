import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import {
  AsField,
  AsFieldScope,
  AsForm,
  AsFormRoot,
  createAsFormDef,
  fieldOf,
  useAsField,
  useAsForm,
  useAsNumberInput,
  useAsTextInput,
  useAsUnion,
  type AsComponentProps,
  type FormFieldDef,
} from "../index";
import { EmptiedChoice } from "./fixtures/emptied-union.as";
import { types } from "./form-helpers";
import { button, click, input, render, settle } from "./helpers";

/** Inputs of the app, by the hooks alone. */
function OwnText({ field }: { field: FormFieldDef }) {
  const { value, onChange, emptiedValue, onBlur, error } = useAsField<string>(field);
  const write = (typed: string | undefined) => onChange(typed || (emptiedValue as undefined));
  return (
    <>
      <input {...useAsTextInput(value, write).inputProps} onBlur={onBlur} />
      {error && <em role="alert">{error}</em>}
    </>
  );
}
function OwnNumber({ field }: { field: FormFieldDef }) {
  const props = useAsField<number>(field);
  return (
    <>
      <input {...useAsNumberInput(props).inputProps} />
      {props.error && <em role="alert">{props.error}</em>}
    </>
  );
}

function Shown({ field, children }: { field: FormFieldDef; children: typeof ownInput }) {
  const { position } = useAsField(field);
  const { isSet, innerField, currentIndex, changeVariant, ...union } = useAsUnion(field, {
    position,
  });
  if (!isSet || !innerField) {
    return (
      <button type="button" onClick={() => changeVariant(1)}>
        Add
      </button>
    );
  }
  return (
    <AsFieldScope key={currentIndex} position={union.position}>
      {children(innerField)}
    </AsFieldScope>
  );
}
const ownInput = (field: FormFieldDef): ReactNode =>
  field.type === "number" ? <OwnNumber field={field} /> : <OwnText field={field} />;

/** A union of the app in the `types` map, with our `<AsField>` for the input. */
function OwnUnion({ field }: AsComponentProps) {
  const { isSet, innerField, currentIndex, position, changeVariant } = useAsUnion(field);
  return isSet && innerField ? (
    <AsFieldScope key={currentIndex} position={position}>
      <AsField field={innerField} />
    </AsFieldScope>
  ) : (
    <button type="button" onClick={() => changeVariant(1)}>
      Add
    </button>
  );
}
OwnUnion.readsValue = false;

/** An input of the app in the `types` map, with nothing around it. */
function Plain({ field, value, onChange, onBlur, emptiedValue }: AsComponentProps<any>) {
  const write = (typed: string | undefined) => {
    onChange(typed ? (field.type === "number" ? Number(typed) : typed) : emptiedValue);
  };
  return <input {...useAsTextInput(value?.toString(), write).inputProps} onBlur={onBlur} />;
}

type Made = ReturnType<typeof make>;

function HooksAlone({ def, formData }: Made) {
  return (
    <AsFormRoot form={useAsForm({ def, formData })}>
      <Shown field={fieldOf(def, "choice")}>{ownInput}</Shown>
      <OwnText field={fieldOf(def, "note")} />
    </AsFormRoot>
  );
}

const forms: Record<string, (made: Made) => ReactNode> = {
  "with hooks alone": (made) => <HooksAlone {...made} />,
  "with a union of the app and our inputs": (made) => (
    <AsForm {...made} types={{ ...types, union: OwnUnion }} />
  ),
  "with our union and inputs of the app without our shell": (made) => (
    <AsForm {...made} types={{ ...types, text: Plain, number: Plain }} />
  ),
  "with our components": (made) => <AsForm {...made} types={types} />,
};

function make(choice?: string | number) {
  const made = createAsFormDef(EmptiedChoice);
  made.formData.value.choice = choice;
  return made;
}

describe.each(Object.keys(forms))("an optional `string | number`, %s", (name) => {
  // WHY: emptied, the union is unset, and its input was gone while the user was typing in it.
  it.each([
    ["a text", "abc", "de", "de"],
    ["a number", 12, "3", 3],
  ])(
    "%s that is emptied keeps its input until the user leaves it",
    async (_, start, typed, stored) => {
      const made = make(start);
      const { container } = await render(forms[name]!(made));
      const element = container.querySelector("input")!;
      const put = async (text: string) => {
        input(element, text);
        await settle();
      };
      element.focus();
      await put("");
      expect(made.formData.value.choice).toBeUndefined();
      expect(container.querySelector("input")).toBe(element);
      expect(document.activeElement).toBe(element);
      expect(container.querySelector('[role="alert"]')).toBeNull();

      await put(typed);
      expect(made.formData.value.choice).toBe(stored);
      await put("");
      [...container.querySelectorAll("input")].at(-1)!.focus();
      await settle();
      expect(element.isConnected).toBe(false);
      expect(container.textContent).toContain("Add");
    },
  );
});

// WHY: a number starts empty, and the union was then set for good, with nothing in it.
it.each(Object.keys(forms).slice(0, 2))(
  "a number switched to and left empty is not there any more, %s",
  async (name) => {
    const { container } = await render(forms[name]!(make()));
    await click(button(container, "Add"));
    const element = container.querySelector("input")!;
    element.focus();
    element.blur();
    await settle();
    expect(element.isConnected).toBe(false);
    expect(button(container, "Add")).toBeDefined();
  },
);

// WHY: the same for a field with "Not set" in markup of the app: the input was gone with its last letter.
it('an optional field with a "Not set" of the app keeps its input while the user is in it', async () => {
  const { def, formData } = createAsFormDef(EmptiedChoice);
  formData.value.note = "abc";
  function Note() {
    const { value, onChange, onBlur, isSet, switchedOn } = useAsField(fieldOf(def, "note"));
    const { inputProps } = useAsTextInput(value, (typed) => onChange(typed || undefined));
    return (
      <>
        {isSet || switchedOn ? <input {...inputProps} onBlur={onBlur} /> : <i>Not set</i>}
        <button type="button" onClick={() => onChange(undefined)}>
          ×
        </button>
      </>
    );
  }
  function Page() {
    return (
      <AsFormRoot form={useAsForm({ def, formData })}>
        <Note />
      </AsFormRoot>
    );
  }
  const { container } = await render(<Page />);
  const element = container.querySelector("input")!;
  element.focus();
  input(element, "");
  await settle();
  expect(formData.value.note).toBeUndefined();
  expect(container.querySelector("input")).toBe(element);
  input(element, "x");
  await settle();
  expect(formData.value.note).toBe("x");

  // A button that empties it has no input to keep.
  button(container, "×").focus();
  await click(button(container, "×"));
  expect(container.textContent).toContain("Not set");
});
