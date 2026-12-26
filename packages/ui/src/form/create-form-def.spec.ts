import { defineAnnotatedType } from "@atscript/typescript/utils";
import type { TAtscriptAnnotatedType } from "@atscript/typescript/utils";
import { describe, expect, it } from "vitest";
import {
  DB_AMOUNT_CURRENCY,
  DB_AMOUNT_CURRENCY_REF,
  UI_FORM_FN_HIDDEN,
  UI_FORM_TYPE,
} from "../shared/annotation-keys";
import { buildUnionVariants, createFormDef } from "./create-form-def";
import { valueHelpScope } from "../value-help/scope";
import { isArrayField, isObjectField, isTupleField, isUnionField } from "./types";
import type {
  FormArrayFieldDef,
  FormDef,
  FormFieldDef,
  FormObjectFieldDef,
  FormTupleFieldDef,
  FormUnionFieldDef,
} from "./types";
import {
  ActionTagObject,
  DerivedRow,
  ArrayOfString,
  ArrayWithFormType,
  ComponentNestedObject,
  DayOrWord,
  DecimalCurrencyObject,
  DecimalObject,
  DecimalPrefixRefObject,
  DecimalSuffixObject,
  DecimalUnitObject,
  DescribedNestedObject,
  FlatNestedObject,
  HiddenNestedObject,
  HiddenObject,
  LabeledNestedObject,
  LabeledTypedNestedObject,
  LiteralUnionRadio,
  MixedUnion,
  MultiVariantUnion,
  NumberPrefixObject,
  NumberSuffixRefObject,
  NumberUnitObject,
  NumberUnitRefObject,
  ObjectWithOrder,
  OrderedNestedObject,
  PushedDownNestedObject,
  PartialOrderObject,
  PersonStringUnion,
  PhantomObject,
  PlainNumberObject,
  PureLiteralUnion,
  RadioTagObject,
  ReferencedFlatNestedObject,
  ReferencedLabeledNestedObject,
  RootArrayContainer,
  SelectTagObject,
  SelectTagWithUiType,
  SimpleObject,
  StaticObject,
  StringDateObject,
  TagsArrays,
  TextareaObject,
  TimestampObject,
  TextDateObject,
  TupleRgbPicker,
  TupleTwo,
  TypedNestedObject,
  UiTypedNestedObject,
  UnionWithFormType,
  VersionedObject,
} from "../__tests__/fixtures/create-form-def.as";
import { CountedRow, StampedRow } from "../__tests__/fixtures/update-stamps.as";
import { RenamedVersionForm } from "../__tests__/fixtures/form-diff.as";

// ── Helpers ──────────────────────────────────────────────────

/** Pull a prop type from a fixture interface by name. */
function prop(
  iface: { type: { props: Map<string, TAtscriptAnnotatedType> } },
  name: string,
): TAtscriptAnnotatedType {
  const p = iface.type.props.get(name);
  if (!p) throw new Error(`prop ${name} not found on fixture`);
  return p;
}

/** A top-level field of a def by path. */
function field(def: FormDef, path: string): FormFieldDef {
  return def.fields.find((f) => f.path === path)!;
}

// ── Tests ────────────────────────────────────────────────────

describe("createFormDef", () => {
  describe("object types", () => {
    it("creates fields for a simple object with string/number/boolean props", () => {
      const def = createFormDef(SimpleObject);

      expect(def.fields).toHaveLength(3);
      expect(def.fields[0]!.path).toBe("name");
      expect(def.fields[0]!.type).toBe("text");
      expect(def.fields[1]!.path).toBe("age");
      expect(def.fields[1]!.type).toBe("number");
      expect(def.fields[2]!.path).toBe("active");
      expect(def.fields[2]!.type).toBe("checkbox");
    });

    it("sets rootField as an object field", () => {
      const def = createFormDef(StaticObject);

      expect(def.rootField.type).toBe("object");
      expect(def.rootField.path).toBe("");
      expect(isObjectField(def.rootField)).toBe(true);
      expect((def.rootField as FormObjectFieldDef).objectDef).toBe(def);
    });

    it("populates flatMap with all field paths", () => {
      const def = createFormDef(SimpleObject);

      expect(def.flatMap.size).toBeGreaterThanOrEqual(2);
      expect(def.flatMap.has("name")).toBe(true);
      expect(def.flatMap.has("age")).toBe(true);
    });

    it("sorts fields by @ui.form.order", () => {
      const def = createFormDef(ObjectWithOrder);

      expect(def.fields.map((f) => f.path)).toEqual(["name", "email", "bio"]);
    });

    it("fields without @ui.form.order come after ordered fields", () => {
      const def = createFormDef(PartialOrderObject);

      expect(def.fields[0]!.path).toBe("first");
      expect(def.fields[1]!.path).toBe("unordered");
    });

    it("@ui.type annotation overrides default type inference", () => {
      const def = createFormDef(TextareaObject);

      expect(def.fields[0]!.type).toBe("textarea");
    });

    it("@ui.form.hidden field still appears in fields", () => {
      const def = createFormDef(HiddenObject);

      expect(def.fields).toHaveLength(2);
      expect(def.fields.find((f) => f.path === "secret")).toBeDefined();
    });

    it("phantom type field has phantom: true", () => {
      const def = createFormDef(PhantomObject);

      expect(def.fields[0]!.phantom).toBe(true);
    });

    it("allStatic is true when no ui.form.fn.* annotations exist", () => {
      const def = createFormDef(StaticObject);

      expect(def.fields[0]!.allStatic).toBe(true);
    });

    it("skips opts.versionColumn from fields[] but keeps it in flatMap", () => {
      const def = createFormDef(VersionedObject, { versionColumn: "version" });
      // OCC version column must not render as a user-editable field.
      expect(def.fields.map((f) => f.path)).toEqual(["name", "age"]);
      // But it must remain in the type tree — wire serialization and the
      // server-side $cas auto-lift rely on the field still existing.
      expect(def.flatMap.has("version")).toBe(true);

      // Control: without the opt, the field renders normally — proves the
      // skip is opt-in and non-versioned tables stay unaffected.
      const defNoOpt = createFormDef(VersionedObject);
      expect(defNoOpt.fields.map((f) => f.path)).toContain("version");
    });

    it("skips the @db.column.version field without opts.versionColumn, in every mode", () => {
      const pathsOf = (opts?: Parameters<typeof createFormDef>[1]) =>
        createFormDef(RenamedVersionForm, opts).fields.map((f) => f.path);
      expect(pathsOf({ mode: "edit" })).toEqual(["name", "payload.customerId", "customerId"]);
      expect(pathsOf()).toEqual(pathsOf({ mode: "edit" }));
      expect(pathsOf({ versionColumn: undefined })).not.toContain("rev");
      // `false` shows it; the database fills it when a create form leaves it empty.
      for (const mode of ["create", "edit"] as const) {
        const def = createFormDef(RenamedVersionForm, { mode, versionColumn: false });
        const rev = def.fields.find((f) => f.path === "rev")!;
        expect(rev.prop.optional ?? false).toBe(mode === "create");
      }
      // An explicit option still wins.
      expect(
        createFormDef(RenamedVersionForm, { mode: "edit", versionColumn: "name" }).fields.map(
          (f) => f.path,
        ),
      ).toContain("rev");
    });
  });

  it("marks a @db.column.derived field derived from its metadata", () => {
    const def = createFormDef(DerivedRow);
    expect(def.fields.filter((f) => f.derived).map((f) => f.path)).toEqual(["customerId"]);
  });

  it("marks a /meta `readOnly` field derived (since 0.1.205)", () => {
    // WHY: a field not in the endpoint's write model reaches the client as a plain
    // typed field; only `/meta.fields[path].readOnly` tells it apart.
    const def = createFormDef(DerivedRow, {
      metaFields: { name: { readOnly: true }, id: {} },
    });
    expect(def.fields.filter((f) => f.derived).map((f) => f.path)).toEqual(["name", "customerId"]);
  });

  describe("@db.onUpdate.now (mode)", () => {
    it("an edit form marks every update stamp derived, with or without a default", () => {
      const def = createFormDef(StampedRow, { mode: "edit" });
      expect(def.fields.filter((f) => f.derived).map((f) => f.path)).toEqual([
        "updatedAt",
        "editedAt",
        "trace.updatedAt",
        "touchedAt",
      ]);
      // An embedded object and an array item are set by the server too.
      const audit = field(def, "audit") as FormObjectFieldDef;
      expect(audit.objectDef.fields.map((f) => [f.path, f.derived])).toEqual([["updatedAt", true]]);
      const lines = field(def, "lines") as FormArrayFieldDef;
      const item = (lines.itemField as FormObjectFieldDef).objectDef.fields;
      expect(item.map((f) => [f.path, f.derived])).toEqual([
        ["qty", undefined],
        ["updatedAt", true],
      ]);
      // `T | null` is marked as a whole (above); a shared interface too.
      const stamped = field(def, "stampedAudit") as FormObjectFieldDef;
      expect(stamped.objectDef.fields[0]!.derived).toBe(true);
    });

    it("leaves a stamp below a tuple or a union of several types editable", () => {
      const def = createFormDef(StampedRow, { mode: "edit" });
      const pair = field(def, "pair") as FormTupleFieldDef;
      expect(pair.derived).toBeUndefined();
      expect(pair.itemFields[0]!.derived).toBeUndefined();
      const either = field(def, "either") as FormUnionFieldDef;
      expect(either.unionVariants[0]!.def!.fields[0]!.derived).toBeUndefined();
    });

    it("leaves an array element and a field reference editable — no property of their own", () => {
      const def = createFormDef(StampedRow, { mode: "edit" });
      const stamps = field(def, "stamps") as FormArrayFieldDef;
      expect(stamps.itemField.derived).toBeUndefined();
      const ref = field(def, "refTouched") as FormUnionFieldDef;
      expect(ref.derived).toBeUndefined();
      expect(ref.unionVariants.map((v) => v.itemField?.derived)).toEqual([undefined, undefined]);
    });

    it("a create form (the default) leaves update stamps editable", () => {
      for (const def of [
        createFormDef(StampedRow),
        createFormDef(StampedRow, { mode: "create" }),
      ]) {
        expect(def.fields.filter((f) => f.derived)).toEqual([]);
        const audit = field(def, "audit") as FormObjectFieldDef;
        expect(audit.objectDef.fields[0]!.derived).toBeUndefined();
      }
    });
  });

  describe("FormDef.edit (since 0.1.205)", () => {
    // WHY: the create / edit switch of an emptied business optional field (unset vs its empty value).
    it('mode: "edit" marks the def; a create form (the default) leaves it unset', () => {
      expect(createFormDef(CountedRow, { mode: "edit" }).edit).toBe(true);
      expect(createFormDef(CountedRow).edit).toBeUndefined();
      expect(createFormDef(CountedRow, { mode: "create" }).edit).toBeUndefined();
    });
  });

  describe("@db.onUpdate.inc (mode)", () => {
    it("an edit form marks a change counter derived", () => {
      const def = createFormDef(CountedRow, { mode: "edit" });
      expect(def.fields.filter((f) => f.derived).map((f) => f.path)).toEqual(["revision"]);
    });

    it("a create form (the default) leaves it editable", () => {
      expect(createFormDef(CountedRow).fields.filter((f) => f.derived)).toEqual([]);
    });
  });

  describe("nested objects", () => {
    it("inlines an object that carries no annotation of its own", () => {
      const def = createFormDef(FlatNestedObject);

      // Children should appear at top level (address.street, address.city)
      expect(def.fields.some((f) => f.path === "address.street")).toBe(true);
      expect(def.fields.some((f) => f.path === "address.city")).toBe(true);
      // The address object itself should NOT appear as a field
      expect(def.fields.find((f) => f.path === "address")).toBeUndefined();
    });

    it("keeps object as structured field when @meta.label is present", () => {
      const def = createFormDef(LabeledNestedObject);

      const addressField = def.fields.find((f) => f.path === "address");
      expect(addressField).toBeDefined();
      expect(addressField!.type).toBe("object");
      expect(isObjectField(addressField!)).toBe(true);
    });

    it("keeps object as structured field when @ui.form.component is present", () => {
      const def = createFormDef(ComponentNestedObject);

      const addressField = def.fields.find((f) => f.path === "address");
      expect(addressField).toBeDefined();
    });

    // WHY: the field, a union variant and AsField each read `@ui.form.component` themselves;
    // the def carries it once, so `resolveComponent(field, maps)` gets it from the def.
    it("@ui.form.component surfaces as `component` (since 0.1.208)", () => {
      const def = createFormDef(ComponentNestedObject);
      expect(def.fields.find((f) => f.path === "address")!.component).toBe("custom-address");
      expect(def.fields.find((f) => f.path === "address")!.type).toBe("object");
      // A type's own component: the root of a form of it.
      const address = (def.fields[0] as FormObjectFieldDef).objectDef;
      expect(address.rootField.component).toBe("custom-address");
      expect(createFormDef(LabeledNestedObject).fields[0]!.component).toBeUndefined();
    });

    it("@ui.form.type on a structured object surfaces as `customType`, type stays 'object'", () => {
      const def = createFormDef(LabeledTypedNestedObject);

      const addressField = def.fields.find((f) => f.path === "address");
      expect(addressField!.type).toBe("object");
      expect(isObjectField(addressField!)).toBe(true);
      expect(addressField!.customType).toBe("address-card");
    });

    // Each of the four below used to inline, which dropped the annotation
    // on the floor: it was read off a prop that never became a field.
    it("keeps object as structured field when @meta.description is present", () => {
      const def = createFormDef(DescribedNestedObject);

      expect(def.fields.find((f) => f.path === "address")).toBeDefined();
      expect(def.fields.find((f) => f.path === "address.street")).toBeUndefined();
    });

    // Production treats the two as one `??` pair, so they are pinned as one.
    it.each([
      ["@ui.form.type", TypedNestedObject],
      ["@ui.type", UiTypedNestedObject],
    ])("keeps object as structured field when %s is present without a label", (_name, fixture) => {
      const addressField = createFormDef(fixture).fields.find((f) => f.path === "address");
      expect(addressField!.type).toBe("object");
      expect(addressField!.customType).toBe("address-card");
    });

    it("keeps an object marked @ui.form.pushDown so it can be partitioned", () => {
      const def = createFormDef(PushedDownNestedObject);

      const consent = def.fields.find((f) => f.path === "consent");
      expect(consent?.pushDown).toBe(true);
      expect(def.pushDownFields.map((f) => f.path)).toEqual(["consent"]);
      expect(def.mainFields.map((f) => f.path)).toEqual(["name"]);
    });

    it("keeps a hidden object as one field so the whole struct hides with it", () => {
      const def = createFormDef(HiddenNestedObject);

      expect(def.fields.find((f) => f.path === "secret")).toBeDefined();
      // The children must not escape the hidden parent into the parent grid
      expect(def.fields.find((f) => f.path === "secret.token")).toBeUndefined();
      expect(def.fields.find((f) => f.path === "visible")).toBeDefined();
    });

    it("keeps an @ui.form.fn.hidden object as one field", () => {
      // ui-fns declares `@ui.form.fn.hidden`, so it is absent from this
      // build's `AtscriptMetadata` and cannot appear in an `.as` fixture here.
      const inner = defineAnnotatedType("object").prop("token", prop(SimpleObject, "name")).$type;
      inner.metadata.set(
        UI_FORM_FN_HIDDEN as keyof AtscriptMetadata,
        "(v, d) => !d.visible" as never,
      );
      const type = defineAnnotatedType("object").prop("secret", inner).$type;

      const def = createFormDef(type);
      expect(def.fields.find((f) => f.path === "secret")).toBeDefined();
      expect(def.fields.find((f) => f.path === "secret.token")).toBeUndefined();
    });

    it("@ui.form.order alone does not turn a namespace object into a field", () => {
      const def = createFormDef(OrderedNestedObject);

      expect(def.fields.find((f) => f.path === "address")).toBeUndefined();
      expect(def.fields.find((f) => f.path === "address.street")).toBeDefined();
    });

    it("treats a referenced interface exactly like an inline object literal", () => {
      const inline = createFormDef(FlatNestedObject);
      const referenced = createFormDef(ReferencedFlatNestedObject);

      expect(referenced.fields.map((f) => f.path)).toEqual(inline.fields.map((f) => f.path));

      const labeled = createFormDef(ReferencedLabeledNestedObject);
      expect(labeled.fields.find((f) => f.path === "address")!.type).toBe("object");
    });
  });

  describe("array fields", () => {
    it("creates FormArrayFieldDef for array props", () => {
      const def = createFormDef(ArrayOfString);

      const field = def.fields.find((f) => f.path === "tags");
      expect(field).toBeDefined();
      expect(field!.type).toBe("array");
      expect(isArrayField(field!)).toBe(true);

      const arrayField = field as FormArrayFieldDef;
      expect(arrayField.itemType).toBeDefined();
      expect(arrayField.itemField).toBeDefined();
      expect(arrayField.itemField.path).toBe("");
    });

    it("@ui.form.type on an array field surfaces as `customType`, type stays 'array'", () => {
      const def = createFormDef(ArrayWithFormType);

      const field = def.fields.find((f) => f.path === "tags");
      // Kind stays — type guards / validator / item recursion keep working.
      expect(field!.type).toBe("array");
      expect(isArrayField(field!)).toBe(true);
      // Override surfaces on `customType` for the renderer's types-map lookup.
      expect(field!.customType).toBe("tag-input");
    });

    it("`tags` outside an array is ignored (the field keeps its own renderer)", () => {
      const type = defineAnnotatedType("object")
        .prop(
          "name",
          defineAnnotatedType().designType("string").annotate(UI_FORM_TYPE, "tags").$type,
        )
        .prop(
          "pair",
          defineAnnotatedType("tuple")
            .item(defineAnnotatedType().designType("string").$type)
            .annotate(UI_FORM_TYPE, "tags").$type,
        ).$type;
      const def = createFormDef(type);
      expect(def.fields.map((f) => [f.path, f.type, f.customType])).toEqual([
        ["name", "text", undefined],
        ["pair", "tuple", undefined],
      ]);
    });

    it("free-entry arrays dispatch to `tags`: explicit, or a multiselect with no options", () => {
      const def = createFormDef(TagsArrays);
      const custom = (path: string) => def.fields.find((f) => f.path === path)!.customType;
      expect(custom("tags")).toBe("tags");
      expect(custom("plainMulti")).toBe("tags");
      expect(custom("pickMulti")).toBe("multiselect");
    });
  });

  describe("union fields", () => {
    it("creates FormUnionFieldDef for multi-variant unions", () => {
      const def = createFormDef(MultiVariantUnion);

      const field = def.fields.find((f) => f.path === "value");
      expect(field).toBeDefined();
      expect(field!.type).toBe("union");
      expect(isUnionField(field!)).toBe(true);

      const unionField = field as FormUnionFieldDef;
      expect(unionField.unionVariants).toHaveLength(2);
    });

    it("unwraps single-variant unions", () => {
      // Single-variant unions are a degenerate input that `.as` syntax cannot
      // express (every union in atscript needs ≥2 items); we construct one
      // programmatically to exercise the unwrap branch.
      const unionType = defineAnnotatedType("union").item(prop(SimpleObject, "name")).$type;
      const type = defineAnnotatedType("object").prop("value", unionType).$type;
      const def = createFormDef(type);

      const field = def.fields.find((f) => f.path === "value");
      expect(field).toBeDefined();
      // Should be unwrapped to the inner type, not a union
      expect(field!.type).not.toBe("union");
      expect(field!.type).toBe("text");
    });

    it("pure literal union becomes select (not union)", () => {
      const def = createFormDef(PureLiteralUnion);

      const field = def.fields.find((f) => f.path === "choice");
      expect(field).toBeDefined();
      expect(field!.type).toBe("select");
      expect(isUnionField(field!)).toBe(false);
    });

    it("@ui.type overrides literal union auto-select (e.g. radio)", () => {
      const def = createFormDef(LiteralUnionRadio);

      const field = def.fields.find((f) => f.path === "choice");
      expect(field!.type).toBe("radio");
    });

    it("mixed union (literal + non-literal) stays as union", () => {
      const def = createFormDef(MixedUnion);

      const field = def.fields.find((f) => f.path === "value");
      expect(field!.type).toBe("union");
      expect(isUnionField(field!)).toBe(true);
    });

    it("@ui.form.type on a multi-variant union surfaces as `customType`, type stays 'union'", () => {
      const def = createFormDef(UnionWithFormType);

      const field = def.fields.find((f) => f.path === "contact");
      expect(field!.type).toBe("union");
      expect(isUnionField(field!)).toBe(true);
      expect(field!.customType).toBe("contact-card");
    });
  });

  describe("tuple fields", () => {
    it("creates FormTupleFieldDef for tuple types", () => {
      const def = createFormDef(TupleTwo);

      const field = def.fields.find((f) => f.path === "pair");
      expect(field).toBeDefined();
      expect(field!.type).toBe("tuple");
      expect(isTupleField(field!)).toBe(true);

      const tupleField = field as FormTupleFieldDef;
      expect(tupleField.itemFields).toHaveLength(2);
    });

    it("@ui.form.type on a tuple field surfaces as `customType`, type stays 'tuple'", () => {
      const def = createFormDef(TupleRgbPicker);

      const field = def.fields.find((f) => f.path === "logoRgb");
      expect(field!.type).toBe("tuple");
      expect(isTupleField(field!)).toBe(true);
      expect(field!.customType).toBe("rgb-picker");
    });
  });

  describe("non-object root types", () => {
    it("wraps primitive types as single leaf root field", () => {
      const def = createFormDef(prop(SimpleObject, "name"));

      expect(def.rootField.path).toBe("");
      expect(def.rootField.type).toBe("text");
      expect(def.fields).toHaveLength(1);
      expect(def.fields[0]).toBe(def.rootField);
      expect(def.flatMap.size).toBe(0);
    });

    it("wraps array type as single root field", () => {
      const def = createFormDef(prop(RootArrayContainer, "items"));

      expect(def.rootField.type).toBe("array");
      expect(isArrayField(def.rootField)).toBe(true);
    });
  });

  describe("primitive tags", () => {
    it("resolves 'select' tag to select type", () => {
      const def = createFormDef(SelectTagObject);

      expect(def.fields[0]!.type).toBe("select");
    });

    it("resolves 'radio' tag to radio type", () => {
      const def = createFormDef(RadioTagObject);

      expect(def.fields[0]!.type).toBe("radio");
    });

    it("resolves 'action' tag to action type with phantom", () => {
      const def = createFormDef(ActionTagObject);

      expect(def.fields[0]!.type).toBe("action");
      expect(def.fields[0]!.phantom).toBe(true);
    });

    it("@ui.type takes priority over tags", () => {
      const def = createFormDef(SelectTagWithUiType);

      expect(def.fields[0]!.type).toBe("custom-select");
    });
  });

  describe("measurement & date dispatch", () => {
    it("number.timestamp tag → 'datetime' type", () => {
      const def = createFormDef(TimestampObject);

      expect(def.fields[0]!.type).toBe("datetime");
    });

    it("string.day and string.date → 'date', string.isoDate → 'datetime'; a declared type wins", () => {
      const def = createFormDef(TextDateObject);

      expect(def.fields.map((f) => [f.path, f.type])).toEqual([
        ["day", "date"],
        ["at", "datetime"],
        ["typed", "text"],
        ["plain", "text"],
        ["exact", "date"],
        ["exactOrNone", "union"],
      ]);
    });

    it('names a day in a union "Date", and edits it as one', () => {
      const variants = createFormDef(DayOrWord).fields.map((f) =>
        isUnionField(f)
          ? f.unionVariants.map((v) => [v.label, v.labelCode, v.itemField?.type])
          : [],
      );
      expect(variants).toEqual([
        [
          ["1. Date", "UI_FORM_TYPE_DATE", "date"],
          ["2. String", "UI_FORM_TYPE_STRING", "text"],
        ],
        [
          ["1. Date", "UI_FORM_TYPE_DATE", "date"],
          ["2. Number", "UI_FORM_TYPE_NUMBER", "number"],
        ],
      ]);
    });

    it("decimal design type alone → 'decimal' type", () => {
      const def = createFormDef(DecimalObject);

      expect(def.fields[0]!.type).toBe("decimal");
    });

    it("@db.amount.currency on number → 'decimal' type (currency forces decimal chrome)", () => {
      const prop = defineAnnotatedType().designType("number").tags("number").$type;
      prop.metadata.set(DB_AMOUNT_CURRENCY as keyof AtscriptMetadata, "USD" as never);
      const type = defineAnnotatedType("object").prop("price", prop).$type;
      const def = createFormDef(type);

      expect(def.fields[0]!.type).toBe("decimal");
    });

    it("@db.amount.currency on decimal → 'decimal' type", () => {
      const def = createFormDef(DecimalCurrencyObject);

      expect(def.fields[0]!.type).toBe("decimal");
    });

    it("@db.amount.currency.ref → 'decimal' type", () => {
      const prop = defineAnnotatedType().designType("number").tags("number").$type;
      prop.metadata.set(DB_AMOUNT_CURRENCY_REF as keyof AtscriptMetadata, "currency" as never);
      const type = defineAnnotatedType("object").prop("total", prop).$type;
      const def = createFormDef(type);

      expect(def.fields[0]!.type).toBe("decimal");
    });

    it("@db.unit on number → 'number' type (single-input with suffix)", () => {
      const def = createFormDef(NumberUnitObject);

      expect(def.fields[0]!.type).toBe("number");
    });

    it("@db.unit on decimal → 'decimal' type (decimal chrome with unit suffix)", () => {
      const def = createFormDef(DecimalUnitObject);

      expect(def.fields[0]!.type).toBe("decimal");
    });

    it("@db.unit.ref on number → 'number' type", () => {
      const def = createFormDef(NumberUnitRefObject);

      const field = def.fields.find((f) => f.path === "weight")!;
      expect(field.type).toBe("number");
    });

    it("@ui.form.prefix on number → 'number' type (adornment forces dispatch)", () => {
      const def = createFormDef(NumberPrefixObject);

      expect(def.fields[0]!.type).toBe("number");
    });

    it("@ui.form.suffix on decimal → 'decimal' type", () => {
      const def = createFormDef(DecimalSuffixObject);

      expect(def.fields[0]!.type).toBe("decimal");
    });

    it("@ui.form.suffix.ref on number → 'number' type", () => {
      const def = createFormDef(NumberSuffixRefObject);

      const field = def.fields.find((f) => f.path === "quantity")!;
      expect(field.type).toBe("number");
    });

    it("@ui.form.prefix.ref on decimal → 'decimal' type", () => {
      const def = createFormDef(DecimalPrefixRefObject);

      const field = def.fields.find((f) => f.path === "amt")!;
      expect(field.type).toBe("decimal");
    });

    it("plain number without any adornment → falls through to designType ('number' from dt branch)", () => {
      const def = createFormDef(PlainNumberObject);

      // dt === 'number' fallback — single AsInput type=number.
      expect(def.fields[0]!.type).toBe("number");
    });

    it("@ui.form.type wins over currency dispatch", () => {
      const prop = defineAnnotatedType().designType("number").tags("number").$type;
      prop.metadata.set(DB_AMOUNT_CURRENCY as keyof AtscriptMetadata, "USD" as never);
      prop.metadata.set(UI_FORM_TYPE as keyof AtscriptMetadata, "text" as never);
      const type = defineAnnotatedType("object").prop("price", prop).$type;
      const def = createFormDef(type);

      expect(def.fields[0]!.type).toBe("text");
    });

    it("@ui.form.type 'date' selects date input", () => {
      const def = createFormDef(StringDateObject);

      expect(def.fields[0]!.type).toBe("date");
    });
  });
});

describe("buildUnionVariants", () => {
  it("builds variants from union items", () => {
    const variants = buildUnionVariants(prop(MultiVariantUnion, "value"));
    expect(variants).toHaveLength(2);
    expect(variants[0]!.label).toContain("String");
    expect(variants[1]!.label).toContain("Number");
  });

  it("uses @meta.label for object variant labels", () => {
    const variants = buildUnionVariants(prop(PersonStringUnion, "val"));
    expect(variants[0]!.label).toContain("Person");
  });

  it("single variant has no numeric prefix", () => {
    // Single-variant unions are a degenerate input that `.as` syntax cannot
    // express; we construct one programmatically to assert the no-prefix
    // branch.
    const unionType = defineAnnotatedType("union").item(prop(SimpleObject, "name")).$type;
    const variants = buildUnionVariants(unionType);

    expect(variants).toHaveLength(1);
    expect(variants[0]!.label).not.toMatch(/^\d+\./);
  });

  it("multiple variants have numeric prefixes", () => {
    const variants = buildUnionVariants(prop(MultiVariantUnion, "value"));

    expect(variants[0]!.label).toMatch(/^1\./);
    expect(variants[1]!.label).toMatch(/^2\./);
  });
});

// ── FK ref auto-detection (uses pre-compiled .as fixtures) ────

describe("FK ref fields", () => {
  it("FK prop auto-detects as type: ref", async () => {
    const { BookForm } = await import("../__tests__/fixtures/value-help-fk.as");
    const def = createFormDef(BookForm);

    const fkField = def.fields.find((f) => f.path === "authorId");
    expect(fkField).toBeDefined();
    expect(fkField!.type).toBe("ref");
  });

  it("FK prop respects @ui.type override", async () => {
    const { OverriddenForm } = await import("../__tests__/fixtures/value-help-fk.as");
    const def = createFormDef(OverriddenForm);

    const fkField = def.fields.find((f) => f.path === "authorId");
    expect(fkField!.type).toBe("text");
  });

  it("prop with .ref but no @db.http.path falls through to normal type", async () => {
    const { OrphanRefForm } = await import("../__tests__/fixtures/value-help-fk.as");
    const def = createFormDef(OrphanRefForm);

    const fkField = def.fields.find((f) => f.path === "orphanId");
    expect(fkField!.type).toBe("number");
  });

  it("carries the resolved valueHelpInfo on the field def (renderers never re-walk)", async () => {
    const { BookForm } = await import("../__tests__/fixtures/value-help-fk.as");
    const def = createFormDef(BookForm);

    expect(def.fields.find((f) => f.path === "authorId")!.valueHelpInfo).toEqual({
      url: "/authors",
      targetField: "id",
    });
    // Non-FK fields carry nothing.
    expect(def.fields.find((f) => f.path === "title")!.valueHelpInfo).toBeUndefined();
  });

  it("carries valueHelpInfo even when @ui.type overrides the render type", async () => {
    const { OverriddenForm } = await import("../__tests__/fixtures/value-help-fk.as");
    const def = createFormDef(OverriddenForm);

    const fkField = def.fields.find((f) => f.path === "authorId")!;
    expect(fkField.type).toBe("text");
    expect(fkField.valueHelpInfo).toEqual({ url: "/authors", targetField: "id" });
  });

  it("resolves a reference CHAIN onto the field def", async () => {
    const { IssueView } = await import("../__tests__/fixtures/value-help-fk.as");
    const def = createFormDef(IssueView);

    expect(def.fields.find((f) => f.path === "errorCode")!.valueHelpInfo).toEqual({
      url: "/error-codes",
      targetField: "code",
    });
  });
});

describe("value-help fills on the form def (since 0.1.190)", () => {
  it("keeps the fills the form can write — a read-only sibling's too (since 0.1.191)", async () => {
    const { Customer } = await import("../__tests__/fixtures/value-help-host.as");
    const def = createFormDef(Customer);
    // `locked` is @meta.readonly: the pick writes it, as the text next to a code
    expect(def.fields.find((f) => f.path === "city")!.valueHelpInfo!.fill).toEqual([
      { local: "cityName", target: "name" },
      { local: "country", target: "country" },
      { local: "locked", target: "name" },
    ]);
    expect(def.fields.find((f) => f.path === "countryCode")!.valueHelpInfo!.fill).toEqual([
      { local: "countryName", target: "name" },
    ]);
  });

  it("a fill whose field the form does not have is dropped; none left, no key", () => {
    const city = defineAnnotatedType()
      .designType("string")
      .annotate(
        "ui.valueHelp" as never,
        {
          target: { metadata: new Map([["db.http.path", "/cities"]]) },
          field: "code",
        } as never,
      )
      .annotate("ui.valueHelp.fill" as never, [{ local: "missing", targetField: "name" }] as never)
      .optional().$type;
    const form = defineAnnotatedType("object").prop("city", city).$type;
    const info = createFormDef(form).fields.find((f) => f.path === "city")!.valueHelpInfo!;
    expect(info).toEqual({ url: "/cities", targetField: "code" });
  });

  it("a derived sibling's fill is dropped; a read-only one the form lacks is dropped too", () => {
    const text = (annotation?: string) => {
      const t = defineAnnotatedType().designType("string");
      if (annotation) t.annotate(annotation as never, true as never);
      return t.optional().$type;
    };
    const city = defineAnnotatedType()
      .designType("string")
      .annotate(
        "ui.valueHelp" as never,
        {
          target: { metadata: new Map([["db.http.path", "/cities"]]) },
          field: "code",
        } as never,
      )
      .annotate(
        "ui.valueHelp.fill" as never,
        [
          { local: "cityName", targetField: "name" },
          { local: "computed", targetField: "name" },
          // read-only and left out of the served type (a permission layer projected it out)
          { local: "hidden", targetField: "country" },
        ] as never,
      )
      .optional().$type;
    const form = defineAnnotatedType("object")
      .prop("city", city)
      .prop("cityName", text("meta.readonly"))
      .prop("computed", text("db.column.derived")).$type;
    const info = createFormDef(form).fields.find((f) => f.path === "city")!.valueHelpInfo!;
    expect(info.fill).toEqual([{ local: "cityName", target: "name" }]);
  });
});

describe("value-help siblings of a namespace object's field (since 0.1.190)", () => {
  it("scopes host references and fills to the field's parent", async () => {
    const { Shipment } = await import("../__tests__/fixtures/value-help-host.as");
    const def = createFormDef(Shipment);
    const city = def.fields.find((f) => f.path === "shipping.city")!;
    expect(city.valueHelpInfo).toMatchObject({
      hostFilter: [{ target: "country", local: "shipping.country" }],
      fill: [{ local: "shipping.cityName", target: "name" }],
    });
    // the form's own `country` is another field: a value there scopes nothing
    expect(
      valueHelpScope(city.valueHelpInfo!, (p) => ({ country: "FR", "shipping.country": "DE" })[p]),
    ).toEqual({ filter: { country: "DE" }, pinned: ["country"] });
  });
});
