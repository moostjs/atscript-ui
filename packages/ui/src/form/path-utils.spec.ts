import { defineAnnotatedType } from "@atscript/typescript/utils";
import { describe, expect, it } from "vitest";
import {
  NewBookForm,
  NewBookLine,
  PickerlessRefForm,
} from "../__tests__/fixtures/value-help-fk.as";
import { Author } from "../__tests__/fixtures/value-help-target.as";
import { extractValueHelp } from "../value-help/extract-ref";
import { createFormData, detectUnionVariant, joinPath, setByPath } from "./path-utils";
import type { FormUnionVariant } from "./types";

describe("joinPath", () => {
  it("joins a non-empty prefix and segment with a dot", () => {
    expect(joinPath("a", "b")).toBe("a.b");
  });

  it("joins dotted prefix and dotted segment", () => {
    expect(joinPath("a.b", "c.d")).toBe("a.b.c.d");
  });

  it("returns the prefix as-is when the segment is empty (no trailing dot)", () => {
    expect(joinPath("a.b", "")).toBe("a.b");
  });

  it("returns the segment as-is when the prefix is empty (no leading dot)", () => {
    expect(joinPath("", "c.d")).toBe("c.d");
  });

  it("returns empty string when both sides are empty", () => {
    expect(joinPath("", "")).toBe("");
  });
});

function literal(value: string) {
  return defineAnnotatedType().designType("string").value(value).$type;
}

function stringProp() {
  return defineAnnotatedType().designType("string").$type;
}

function numberProp() {
  return defineAnnotatedType().designType("number").$type;
}

function variant(label: string, type: ReturnType<typeof stringProp>): FormUnionVariant {
  return { label, type };
}

describe("setByPath", () => {
  it("creates missing objects, and arrays where the next segment is an index", () => {
    const data: Record<string, unknown> = { value: { a: 1 } };
    setByPath(data, "b.c", 2);
    setByPath(data, "items.0.name", "x");
    expect(data.value).toEqual({ a: 1, b: { c: 2 }, items: [{ name: "x" }] });
  });

  it("creates a missing root instead of throwing", () => {
    const obj: Record<string, unknown> = { value: undefined };
    setByPath(obj, "a.b", 1);
    expect(obj.value).toEqual({ a: { b: 1 } });
    const list: Record<string, unknown> = { value: null };
    setByPath(list, "0", "first");
    expect(list.value).toEqual(["first"]);
  });
});

describe("detectUnionVariant", () => {
  it("returns 0 immediately when there is a single variant", () => {
    const variants = [variant("only", stringProp())];
    expect(detectUnionVariant("anything", variants)).toBe(0);
    expect(detectUnionVariant(null, variants)).toBe(0);
  });

  describe("discriminator fast-path", () => {
    function discriminatedVariants() {
      const urlImage = defineAnnotatedType("object")
        .prop("kind", literal("url"))
        .prop("url", stringProp()).$type;
      const uploadImage = defineAnnotatedType("object")
        .prop("kind", literal("upload"))
        .prop("fileId", stringProp()).$type;
      const inlineImage = defineAnnotatedType("object")
        .prop("kind", literal("inline"))
        .prop("data", stringProp()).$type;
      return [
        variant("UrlImage", urlImage),
        variant("UploadImage", uploadImage),
        variant("InlineImage", inlineImage),
      ];
    }

    it("returns the variant matching the discriminator value", () => {
      const variants = discriminatedVariants();
      expect(detectUnionVariant({ kind: "url", url: "https://x" }, variants)).toBe(0);
      expect(detectUnionVariant({ kind: "upload", fileId: "abc" }, variants)).toBe(1);
      expect(detectUnionVariant({ kind: "inline", data: "xyz" }, variants)).toBe(2);
    });

    it("looks up by discriminator regardless of variant declaration order", () => {
      // Same union as above with the variants reordered — the discriminator
      // hash is computed against the new order, so lookups still resolve.
      const variants = discriminatedVariants().toReversed();
      expect(detectUnionVariant({ kind: "url", url: "https://x" }, variants)).toBe(2);
      expect(detectUnionVariant({ kind: "upload", fileId: "abc" }, variants)).toBe(1);
    });

    it("falls through to validator search when discriminator value is unknown", () => {
      const variants = discriminatedVariants();
      // `kind: 'unknown'` matches no indexMapping entry; the validator loop
      // also rejects every variant (literal mismatch) — fallback to 0.
      expect(detectUnionVariant({ kind: "unknown" }, variants)).toBe(0);
    });

    it("falls through when value is missing the discriminator field", () => {
      const variants = discriminatedVariants();
      expect(detectUnionVariant({ url: "https://x" }, variants)).toBe(0);
    });

    it("does not mis-detect when the discriminator value is an Object.prototype member name", () => {
      // `indexMapping` is a plain `{}` object, so a tag of `'constructor'`
      // would resolve the prototype function without the own-key guard — and
      // the `idx !== undefined` check would then return that function as a
      // bogus variant index. The own-key guard must reject it and fall through
      // to the validator search (which also rejects → 0), NOT a real variant.
      const variants = discriminatedVariants();
      for (const proto of ["constructor", "toString", "valueOf", "hasOwnProperty"]) {
        expect(detectUnionVariant({ kind: proto }, variants)).toBe(0);
      }
      // A real mapped tag still resolves through the fast-path.
      expect(detectUnionVariant({ kind: "upload", fileId: "abc" }, variants)).toBe(1);
    });
  });

  describe("validator fallback (no discriminator)", () => {
    it("matches heterogeneous primitive variants by type", () => {
      const variants = [variant("String", stringProp()), variant("Number", numberProp())];
      expect(detectUnionVariant("hello", variants)).toBe(0);
      expect(detectUnionVariant(42, variants)).toBe(1);
    });

    it("matches structurally distinct objects by required-prop fingerprint", () => {
      const person = defineAnnotatedType("object")
        .prop("firstName", stringProp())
        .prop("lastName", stringProp()).$type;
      const company = defineAnnotatedType("object")
        .prop("companyName", stringProp())
        .prop("taxId", stringProp()).$type;
      const variants = [variant("Person", person), variant("Company", company)];
      expect(detectUnionVariant({ firstName: "Ada", lastName: "Lovelace" }, variants)).toBe(0);
      expect(detectUnionVariant({ companyName: "ACME", taxId: "1" }, variants)).toBe(1);
    });

    it("returns 0 when no variant validates", () => {
      const variants = [variant("String", stringProp()), variant("Number", numberProp())];
      // Boolean satisfies neither variant.
      expect(detectUnionVariant(true, variants)).toBe(0);
    });

    it("returns 0 when no variant validates undefined", () => {
      const variants = [variant("String", stringProp()), variant("Number", numberProp())];
      expect(detectUnionVariant(undefined, variants)).toBe(0);
    });
  });
});

describe("createFormData primitive-init fallback", () => {
  // atscript's `finalDefault` table handles string/number/boolean/null but
  // returns `undefined` for `decimal` (and any other primitive added later
  // without a structural default). `createFormData` is the "make this
  // value exist" boundary used by the optional-toggle, array-add,
  // tuple-pad, and union-pick flows — returning `undefined` there leaves
  // AsFieldShell stuck in the empty-state placeholder.
  it("returns '0' for a bare decimal prop — the atscript runtime validator (≥ 0.1.54) rejects '' for decimal, so init must commit the canonical zero", () => {
    const prop = defineAnnotatedType().designType("decimal").$type;
    const result = createFormData(prop);
    expect(result.value).toBe("0");
  });

  it("preserves atscript's existing finalDefault for handled primitive types", () => {
    expect(createFormData(defineAnnotatedType().designType("string").$type).value).toBe("");
    expect(createFormData(defineAnnotatedType().designType("number").$type).value).toBe(0);
    expect(createFormData(defineAnnotatedType().designType("boolean").$type).value).toBe(false);
  });

  it("resolver value wins over the fallback when @meta.default is set on a number", () => {
    // The fallback only fires when the resolver returns undefined — a
    // present default should always take precedence.
    const prop = defineAnnotatedType().designType("number").annotate("meta.default", "42").$type;
    const result = createFormData(prop);
    expect(result.value).toBe(42);
  });
});

describe("createFormData — value-help fields start unset (since 0.1.197)", () => {
  // A scalar property the form renders as a value-help picker (a foreign key,
  // a dictionary reference): the structural `0` / `""` is never a valid key, so
  // a new form leaves it unset — a required one then fails validation on submit.
  it("leaves number and string foreign keys and @ui.valueHelp bindings unset, nested ones too; plain fields and @meta.default keep their value", () => {
    expect(createFormData(NewBookForm).value).toStrictEqual({
      title: "",
      pages: 0,
      categoryId: 7,
      shipping: { note: "" },
      lines: [],
    });
  });

  it("keeps a value the resolver gives (@ui.form.fn.value)", () => {
    const resolved = createFormData(NewBookForm, (_prop, path) =>
      path === "authorId" ? 3 : undefined,
    ).value;
    expect(resolved).toMatchObject({ authorId: 3 });
  });

  it("leaves the value-help field of an added array row unset", () => {
    expect(createFormData(NewBookLine).value).toStrictEqual({ qty: 0 });
  });

  it("gives the field itself its value when it is the type created (an optional field switched on)", () => {
    expect(createFormData(NewBookForm.type.props.get("authorId")!).value).toBe(0);
  });

  it("keeps the seed of a value-help field rendered without a picker: a union-typed field, a tuple position", () => {
    // A nullable FK, `string | null` and a literal union with a binding render as a
    // union or a select; a tuple position is no named property.
    expect(createFormData(PickerlessRefForm).value).toStrictEqual({
      authorId: 0,
      code: "",
      grade: "E1",
      pair: [0, ""],
    });
  });

  it("keeps the seed of a nullable FK served with its reference on the union", () => {
    const fk = defineAnnotatedType("union")
      .item(defineAnnotatedType().designType("number").$type)
      .item(defineAnnotatedType().designType("null").$type)
      .annotate("db.rel.FK", true).$type;
    fk.ref = { type: () => Author, field: "id" };
    expect(extractValueHelp(fk)).toBeDefined();
    const form = defineAnnotatedType("object").prop("authorId", fk).$type;
    expect(createFormData(form).value).toStrictEqual({ authorId: 0 });
  });
});
