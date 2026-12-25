import { defineAnnotatedType, type TAtscriptTypeArray } from "@atscript/typescript/utils";
import { describe, expect, it } from "vitest";
import {
  NewBookForm,
  NewBookLine,
  PickerlessRefForm,
} from "../__tests__/fixtures/value-help-fk.as";
import { Author } from "../__tests__/fixtures/value-help-target.as";
import {
  NewEventForm,
  NewRangeForm,
  NewTextDateForm,
  NullableDateForm,
} from "../__tests__/fixtures/date-inputs.as";
import { DefaultsForm } from "../__tests__/fixtures/choices.as";
import { extractValueHelp } from "../value-help/extract-ref";
import { createFormDef } from "./create-form-def";
import { AlongForm } from "../__tests__/fixtures/fields-along.as";
import {
  createFormData,
  detectUnionVariant,
  markUnionVariant,
  fieldsAlongPath,
  joinPath,
  setByPath,
} from "./path-utils";
import { getFormValidator, isFieldRequired } from "./validate";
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
  // WHY: a value the form built for a chosen variant may not show it — an object whose only
  // field starts unset (`{}`) matched no variant and was read as the first one.
  it("reads the variant recorded for a value first (`markUnionVariant`)", () => {
    const withAt = defineAnnotatedType("object").prop("at", stringProp()).$type;
    const withBy = defineAnnotatedType("object").prop("by", stringProp()).$type;
    const variants = [
      variant("text", stringProp()),
      variant("WithAt", withAt),
      variant("WithBy", withBy),
    ];
    const built = {};
    expect(detectUnionVariant(built, variants)).toBe(1);
    markUnionVariant(built, 2);
    expect(detectUnionVariant(built, variants)).toBe(2);
    // read through a (reactive) proxy too; never one of the value's keys
    expect(detectUnionVariant(new Proxy(built, {}), variants)).toBe(2);
    expect([Object.keys(built), JSON.stringify(built)]).toEqual([[], "{}"]);
    expect(detectUnionVariant({}, variants)).toBe(1);
    markUnionVariant("text", 1); // a primitive shows its variant itself: not recorded
    expect(detectUnionVariant("text", variants)).toBe(0);
  });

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

    // WHY: such a row opened as variant 0: the user saw another variant than the stored one, and
    // a save could lose its data.
    describe("a value no variant takes is the one that fits best", () => {
      const required = () =>
        defineAnnotatedType().designType("string").annotate("meta.required", {}).$type;
      const card = defineAnnotatedType("object").prop("card", required()).$type;
      const cash = defineAnnotatedType("object")
        .prop("cash", numberProp())
        .prop("note", required()).$type;
      const variants = [variant("Card", card), variant("Cash", cash)];

      it.each([
        ["a property more", { cash: 5, note: "x", old: 1 }, 1],
        ["an empty required text", { cash: 5, note: "" }, 1],
        ["both", { cash: 5, note: "", old: 1 }, 1],
        ["a number that is empty", { note: "x" }, 1],
        ["the first one", { card: "", old: 1 }, 0],
        ["nothing of either", { old: 1 }, 0],
      ])("%s", (_name, value, index) => {
        expect(detectUnionVariant(value, variants)).toBe(index);
      });

      it("of the kind of the value: a text that breaks its rule is no number", () => {
        const code = defineAnnotatedType()
          .designType("string")
          .annotate("expect.minLength", { length: 5 }).$type;
        const list = defineAnnotatedType("array").of(code).$type;
        const mixed = [
          variant("Number", numberProp()),
          variant("Card", card),
          variant("Code", code),
          variant("Codes", list),
        ];
        expect(detectUnionVariant("ab", mixed)).toBe(2);
        expect(detectUnionVariant(["ab", "cd", "ef"], mixed)).toBe(3);
        expect(detectUnionVariant({ card: "", a: 1, b: 2 }, mixed)).toBe(1);
      });
    });

    it("returns 0 when no variant validates undefined", () => {
      const variants = [variant("String", stringProp()), variant("Number", numberProp())];
      expect(detectUnionVariant(undefined, variants)).toBe(0);
    });
  });
});

// WHY: a new form held a 0 nobody typed: it showed as a value, passed as filled in, and was sent.
describe("createFormData — a number starts unset", () => {
  const scalar = (designType: "string" | "number" | "boolean" | "decimal" | "long") =>
    defineAnnotatedType().designType(designType);

  it.each(["number", "decimal", "long"] as const)(
    "a required %s, alone, in an object, a tuple and as the first variant of a union",
    (designType) => {
      const number = scalar(designType).$type;
      const either = defineAnnotatedType("union").item(number).item(stringProp()).$type;
      const form = defineAnnotatedType("object")
        .prop("name", stringProp())
        .prop("count", number)
        .prop("pair", defineAnnotatedType("tuple").item(number).item(stringProp()).$type)
        .prop("either", either).$type;
      expect(createFormData(number).value).toBeUndefined();
      expect(createFormData(form).value).toStrictEqual({ name: "", pair: [undefined, ""] });
      const errors = getFormValidator(createFormDef(form))({ data: { name: "" } });
      expect(errors.count).toBe("Must not be empty");
    },
  );

  it("one that takes `null` starts null", () => {
    const nullable = defineAnnotatedType("union")
      .item(numberProp())
      .item(defineAnnotatedType().designType("null").$type).$type;
    const form = defineAnnotatedType("object").prop("count", nullable).$type;
    expect(createFormData(form).value).toStrictEqual({ count: null });
    expect(createFormData(nullable).value).toBeNull();
  });

  it("a default counts, also 0; one the type refuses is no 0 either", () => {
    const withDefault = (value: string) => scalar("number").annotate("meta.default", value);
    expect(createFormData(withDefault("42").$type).value).toBe(42);
    expect(createFormData(withDefault("0").$type).value).toBe(0);
    const refused = withDefault("0").annotate("expect.min", { minValue: 1 }).$type;
    expect(createFormData(refused).value).toBeUndefined();
  });

  // WHY: `@meta.default 'paid'` was ignored without a message on a union of texts.
  it("a default of a union is taken as it is written when it is no JSON the type takes", () => {
    expect(createFormData(DefaultsForm).value).toStrictEqual({
      plain: "paid",
      quoted: "paid",
      digit: "2",
      level: 2,
      mixed: "none",
      nothing: null,
      refused: "open",
    });
  });

  it("a text, a checkbox and a number the type names keep their start value", () => {
    expect(createFormData(scalar("string").$type).value).toBe("");
    expect(createFormData(scalar("boolean").$type).value).toBe(false);
    expect(createFormData(scalar("number").value(3).$type).value).toBe(3);
  });
});

describe("createFormData — value-help fields start unset (since 0.1.197)", () => {
  // A scalar property the form renders as a value-help picker (a foreign key,
  // a dictionary reference): the structural `0` / `""` is never a valid key, so
  // a new form leaves it unset — a required one then fails validation on submit.
  it("leaves number and string foreign keys and @ui.valueHelp bindings unset, nested ones too; plain fields and @meta.default keep their value", () => {
    expect(createFormData(NewBookForm).value).toStrictEqual({
      title: "",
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
    expect(createFormData(NewBookLine).value).toStrictEqual({});
  });

  it("a number key is unset too when it is the type created (an optional field switched on)", () => {
    expect(createFormData(NewBookForm.type.props.get("authorId")!).value).toBeUndefined();
  });

  it("keeps the text seed of a value-help field rendered without a picker: a union-typed field, a tuple position", () => {
    // A nullable FK, `string | null` and a literal union with a binding render as a
    // union or a select; a tuple position is no named property.
    expect(createFormData(PickerlessRefForm).value).toStrictEqual({
      authorId: null,
      code: "",
      grade: "E1",
      pair: [undefined, ""],
    });
  });

  it("starts a nullable number FK served with its reference on the union as null", () => {
    const fk = defineAnnotatedType("union")
      .item(defineAnnotatedType().designType("number").$type)
      .item(defineAnnotatedType().designType("null").$type)
      .annotate("db.rel.FK", true).$type;
    fk.ref = { type: () => Author, field: "id" };
    expect(extractValueHelp(fk)).toBeDefined();
    const form = defineAnnotatedType("object").prop("authorId", fk).$type;
    expect(createFormData(form).value).toStrictEqual({ authorId: null });
  });
});

describe("createFormData — a number shown as a date or time input starts unset (since 0.1.209)", () => {
  // WHY: its structural `0` is 1 January 1970, which the date input shows as no date — yet a
  // required one passed validation and a submit sent it.
  it("leaves number.timestamp and a number declared date / time unset, nested and in an added row; a default is kept", () => {
    expect(createFormData(NewEventForm).value).toStrictEqual({
      remindAt: 1767225600000,
      slot: {},
      sessions: [],
    });
    const row = (NewEventForm.type.props.get("sessions")!.type as TAtscriptTypeArray).of;
    expect(createFormData(row).value).toStrictEqual({});
  });

  // WHY: unset, a required one is refused and marked, so a new form is not sent without a date.
  it("a required one left unset is refused and marked", () => {
    const def = createFormDef(NewEventForm);
    const errors = getFormValidator(def)({ data: { ...createFormData(NewEventForm).value } });
    expect(Object.keys(errors).toSorted()).toEqual([
      "day",
      "opens",
      "seats",
      "sequence",
      "slot.at",
      "slot.count",
      "startsAt",
    ]);
    expect(isFieldRequired(def.fields.find((f) => f.path === "startsAt")!)).toBe(true);
  });

  // WHY: a `number.timestamp | null` started at 0 too — and a submit sent 1 January 1970.
  it("a nullable one starts null, a plain nullable number too; optional and database-filled ones do not", () => {
    expect(createFormData(NullableDateForm).value).toStrictEqual({
      startsAt: null,
      day: null,
      seats: null,
    });
    const def = createFormDef(NullableDateForm);
    expect(getFormValidator(def)({ data: { ...createFormData(NullableDateForm).value } })).toEqual(
      {},
    );
  });

  // WHY: a `string.date` / `string.isoDate` started `""`, which a date input shows as no date —
  // a required one then failed as "Invalid date format" instead of REQUIRED, and a plain string
  // declared a date or time input passed and was sent empty.
  it('leaves a string shown as a date or time input unset (a nullable one null) and refuses it as REQUIRED; a string typed text and a plain one keep `""`', () => {
    expect(createFormData(NewTextDateForm).value).toStrictEqual({
      shippedOn: null,
      code: "",
      note: "",
    });
    const def = createFormDef(NewTextDateForm);
    const errors = getFormValidator(def)({ data: { ...createFormData(NewTextDateForm).value } });
    expect(Object.keys(errors).toSorted()).toEqual(["code", "dueOn", "opens", "reviewedAt"]);
    expect(errors.dueOn).toBe(errors.reviewedAt);
    expect(errors.dueOn).not.toBe(errors.code);
    const added = createFormData(NewTextDateForm.type.props.get("dueOn")!);
    expect(added.value).toBeUndefined();
  });

  // WHY: a date a form added (an array item, a tuple position, a union variant) started at 0 too.
  it("an added one starts unset, its default kept", () => {
    const { props } = NewEventForm.type;
    expect(createFormData(props.get("startsAt")!).value).toBeUndefined();
    expect(createFormData(props.get("remindAt")!).value).toBe(1767225600000);
  });
});

describe("createFormData — a tuple of date inputs (since 0.1.211)", () => {
  // WHY: a required `[number.timestamp, number.timestamp]` seeded `[0, 0]` — 1 January 1970,
  // which the inputs show as empty — yet it passed validation and a new record sent it.
  it("starts its date positions unset (a nullable one null), keeps its length and its other positions, and is refused until filled", () => {
    const data = createFormData(NewRangeForm).value;
    expect(data).toStrictEqual({ period: [undefined, undefined], window: [null, undefined] });
    const errors = getFormValidator(createFormDef(NewRangeForm))({ data: { ...data } });
    expect(Object.keys(errors)).toEqual(["period.0", "window.1"]); // a tuple reports its first position
    // An optional one switched on is built on its own: its positions start unset too.
    const pause = NewRangeForm.type.props.get("pause")!;
    expect(createFormData(pause).value).toStrictEqual([undefined, undefined]);
  });
});

describe("fieldsAlongPath (since 0.1.211)", () => {
  // WHY: an error at a field hidden where it is showed nowhere; the form now finds the fields an
  // error's path runs through off the def, rendered or not, and judges them.
  it("walks an object rendered inline, an array's item, a tuple's position and the union variant the data holds", () => {
    const def = createFormDef(AlongForm);
    const data = { value: { pay: { kind: "cash", note: "" } } };
    const along = (path: string) =>
      fieldsAlongPath(def, path, data).map((f) => [f.path, f.field.name]);
    expect(along("shipping.city")).toEqual([["shipping.city", "city"]]);
    expect(along("lines.2.sku")).toEqual([
      ["lines", "lines"],
      ["lines.2", ""],
      ["lines.2.sku", "sku"],
    ]);
    expect(along("range.1")).toEqual([
      ["range", "range"],
      ["range.1", ""],
    ]);
    expect(along("pay.note")).toEqual([
      ["pay", "pay"],
      ["pay.note", "note"],
    ]);
    expect(along("lines.x")).toEqual([["lines", "lines"]]);
    expect(along("nowhere")).toEqual([]);
  });
});
