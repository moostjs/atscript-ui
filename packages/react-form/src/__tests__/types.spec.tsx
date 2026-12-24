import type { Client, PatchOf } from "@atscript/db-client";
import type { ComponentProps } from "react";
import { describe, expectTypeOf, it } from "vitest";
import {
  AsForm,
  AsInput,
  fieldOf,
  useAsArray,
  useAsDecimalInput,
  useAsField,
  useAsForm,
  useAsFormDef,
  useAsFormState,
  useAsNumberInput,
  type AsFormHandle,
  type AsComponentProps,
  type AsTypeComponents,
  type FormDiffOptions,
} from "../index";
import { TwoFieldsForm } from "./fixtures/forms.as";

// Checked by the typecheck of the package; nothing here runs.
/* eslint-disable react-hooks-js/rules-of-hooks */
function check() {
  const { def, formData } = useAsFormDef(TwoFieldsForm, { data: { first: "a", second: "b" } });
  expectTypeOf(formData.value.first).toEqualTypeOf<string>();
  // @ts-expect-error -- `first` is a text
  useAsFormDef(TwoFieldsForm, { data: { first: 1, second: "b" } });

  const form = useAsForm({
    def,
    formData,
    formContext: { user: "ada" },
    onSubmit: (data) => expectTypeOf(data.first).toEqualTypeOf<string>(),
    onChange: (kind, path, _value, data) => {
      expectTypeOf(kind).not.toBeAny();
      expectTypeOf(path).toEqualTypeOf<string>();
      expectTypeOf(data.second).toEqualTypeOf<string>();
    },
  });
  // A number would be written into a text: the field tells what it stores.
  const amount: { value: string | null; onChange: (value: string | null | undefined) => void } = {
    value: "1.50",
    onChange() {},
  };
  // @ts-expect-error -- without `field`
  useAsNumberInput(amount);
  useAsNumberInput({ ...amount, field: def.fields[0]! });
  useAsDecimalInput(amount);
  useAsNumberInput<number>({ value: 1, onChange() {} });

  // The type of the patch, as the app says it, goes into the client without a cast.
  const client = {} as Client<typeof TwoFieldsForm>;
  void client.update(form.getPatch<PatchOf<typeof TwoFieldsForm>>());
  void client.update(form.getState().getPatch<PatchOf<typeof TwoFieldsForm>>());
  expectTypeOf(form.getPatch()).toEqualTypeOf<Record<string, unknown>>();
  const plain: (options?: FormDiffOptions) => Record<string, unknown> = form.getPatch;
  void plain;

  const result = form.submit();
  if (result.ok) expectTypeOf(result.data.first).toEqualTypeOf<string>();
  expectTypeOf(useAsFormState((state) => state.data.first, form)).toEqualTypeOf<string>();
  expectTypeOf(form.getState().formContext).toEqualTypeOf<{ user: string } | undefined>();
  // A handle fits where the data does not matter.
  const any: AsFormHandle<any, any> = form;
  const unknown: AsFormHandle = form;
  form.rebase(form.getState().data);
  form.rebaseOnto({ first: "a", second: "b" });
  // @ts-expect-error: the record itself, not in a container
  form.rebaseOnto({ value: { first: "a", second: "b" } });

  function Stars({ value, onChange }: AsComponentProps<number>) {
    expectTypeOf(value).toEqualTypeOf<number | undefined>();
    onChange(1);
    // @ts-expect-error -- it is a number
    onChange("1");
    return null;
  }
  // A map takes components of any value type; an own name too.
  const types: AsTypeComponents = { text: AsInput, number: Stars, select: Stars, stars: Stars };
  // @ts-expect-error -- a text is no number
  const text: AsTypeComponents = { text: Stars };

  // The value's type goes from the model to the field.
  const { value, onChange } = useAsField(fieldOf(def, "first"));
  expectTypeOf(value).toEqualTypeOf<string | undefined>();
  // @ts-expect-error -- it is a text
  onChange(1);
  expectTypeOf(useAsField(def.rootField).value).toEqualTypeOf<unknown>();
  expectTypeOf(useAsField<number>(def.rootField).value).toEqualTypeOf<number | undefined>();
  // @ts-expect-error -- there is no such field
  const third = () => fieldOf(def, "third");
  // @ts-expect-error -- no component
  const wrong: AsTypeComponents = { text: "input" };

  // @ts-expect-error -- a form is given or described, not both
  const both = <AsForm form={form} def={def} types={types} />;
  // @ts-expect-error -- it submits by `onSubmit`
  const acting = <AsForm def={def} types={types} action={() => {}} />;
  const described = (
    <AsForm
      def={def}
      formData={formData}
      types={types}
      onSubmit={(data) => expectTypeOf(data.first).toEqualTypeOf<string>()}
      renderFooter={({ data }) => data.second.toUpperCase()}
    />
  );
  expectTypeOf(useAsArray(def.rootField).rows[0]!.key).toEqualTypeOf<string>();
  expectTypeOf<ComponentProps<typeof AsInput>["value"]>().toEqualTypeOf<unknown>();
  return [any, unknown, wrong, text, third, both, acting, described];
}

describe("the types", () => {
  it("say what a form's model says", () => {
    expectTypeOf(check).toBeFunction();
  });
});
