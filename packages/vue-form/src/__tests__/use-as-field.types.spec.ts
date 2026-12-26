// Type-level checks, enforced by the type-aware lint (`vp lint`) and `vue-tsc`.
import { fieldOf, type FormArrayFieldDef, type FormDef, type FormFieldDef } from "@atscript/ui";
import { describe, expect, expectTypeOf, it } from "vitest";
import { shallowRef, type ComputedRef, type WritableComputedRef } from "vue";
import {
  useAsArray,
  useAsField,
  useAsTuple,
  useAsUnion,
  type AsFieldPosition,
  type TAsComponentProps,
  type UseAsFieldReturn,
  type UseAsFormFieldReturn,
  type UseAsUnionReturn,
} from "../index";

interface Order {
  product: string;
  pieces?: number;
}
declare const def: FormDef<Order>;
declare const field: FormFieldDef;
declare const props: TAsComponentProps;
// Never run: outside of a component they throw.
const typed = <T>(read: () => T) => read as unknown as T;

describe("useAsField of a field", () => {
  it("takes the type of the value from `fieldOf`, or from the app", () => {
    const product = typed(() => useAsField(fieldOf(def, "product")));
    expectTypeOf(product.model).toEqualTypeOf<WritableComputedRef<string>>();
    const pieces = typed(() => useAsField(() => fieldOf(def, "pieces")));
    expectTypeOf(pieces.model).toEqualTypeOf<WritableComputedRef<number>>();
    const own = typed(() => useAsField<string | null>(shallowRef(field)));
    expectTypeOf(own).toEqualTypeOf<UseAsFormFieldReturn<string | null>>();
    expectTypeOf(typed(() => useAsField(field)).model).toEqualTypeOf<
      WritableComputedRef<unknown>
    >();
    expect(true).toBe(true);
  });

  it("says what is always there, and what may be missing", () => {
    type Own = UseAsFormFieldReturn;
    expectTypeOf<Own["label"]>().toEqualTypeOf<ComputedRef<string>>();
    expectTypeOf<Own["error"]>().toEqualTypeOf<ComputedRef<string | undefined>>();
    expectTypeOf<Own["hidden"]>().toEqualTypeOf<ComputedRef<boolean>>();
    expectTypeOf<Own["inputId"]>().toEqualTypeOf<ComputedRef<string>>();
    expectTypeOf<Own["position"]>().toEqualTypeOf<AsFieldPosition>();
    // Every value a component in the `types` map gets, but for those the app gives a row.
    type Missing = Exclude<
      keyof TAsComponentProps,
      keyof Own | "onRemove" | "canRemove" | "removeLabel" | "arrayIndex"
    >;
    expectTypeOf<Missing>().toEqualTypeOf<never>();
    expect(true).toBe(true);
  });
});

describe("the calls of before", () => {
  it("have the types they had", () => {
    const own = typed(() =>
      useAsField<string>({
        path: () => "a",
        getValue: () => "",
        setValue: (value) => expectTypeOf(value).toEqualTypeOf<string>(),
        rules: [(value) => value.length > 1 || "Too short"],
      }),
    );
    expectTypeOf(own).toEqualTypeOf<UseAsFieldReturn<string>>();
    const inferred = typed(() =>
      useAsField({ path: () => "a", getValue: () => 1, setValue: () => {} }),
    );
    expectTypeOf(inferred.model).toEqualTypeOf<WritableComputedRef<number>>();
    expectTypeOf<ReturnType<typeof useAsField>>().toEqualTypeOf<UseAsFieldReturn<unknown>>();

    expectTypeOf(typed(() => useAsUnion(props))).toEqualTypeOf<UseAsUnionReturn>();
    const locked = {} as ComputedRef<boolean>;
    typed(() => useAsArray(field as FormArrayFieldDef, locked));
    typed(() => useAsTuple(field));
    // @ts-expect-error a field needs its position: a union reads its value there
    typed(() => useAsUnion(field));
    expect(true).toBe(true);
  });
});
