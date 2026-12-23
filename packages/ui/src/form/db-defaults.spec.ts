import { describe, expect, it } from "vitest";
import { serializeMetaType } from "@atscript/db/meta";
import { defineAnnotatedType, type TAtscriptAnnotatedType } from "@atscript/typescript/utils";
import { DbdCounter, DbdTicket } from "../__tests__/fixtures/db-defaults.as";
import { RenamedVersionForm } from "../__tests__/fixtures/form-diff.as";
import { StampedRow } from "../__tests__/fixtures/update-stamps.as";
import { deserializeServedType } from "../i18n/model-texts";
import { createFormDef } from "./create-form-def";
import { isDbDefaulted } from "./db-column";
import { normalizeLoadedEmpty } from "./loaded-empty";
import { emptiedValue } from "./optional-mode";
import { createFormData } from "./path-utils";
import type {
  FormArrayFieldDef,
  FormDef,
  FormFieldDef,
  FormObjectFieldDef,
  FormTupleFieldDef,
  FormUnionFieldDef,
} from "./types";
import { getFormValidator } from "./validate";

/** The fields of `DbdTicket` the database fills. */
const FILLED = ["ID", "createdAt", "code", "priority", "active", "source"];
const UUID = "3f2b8c1e-4a5d-4e6f-9a7b-1c2d3e4f5a6b";

const field = (def: FormDef, path: string): FormFieldDef => {
  const f = def.fields.find((x) => x.path === path);
  if (!f) throw new Error(`no field ${path}`);
  return f;
};
const propOf = (type: TAtscriptAnnotatedType, name: string) =>
  (type.type as { props: Map<string, TAtscriptAnnotatedType> }).props.get(name)!;
const optionalPaths = (def: FormDef) =>
  def.fields.filter((f) => f.prop.optional).map((f) => f.path);
/** The data a new form starts with, the required title typed in. */
const newRow = (type: TAtscriptAnnotatedType) => ({
  ...(createFormData(type).value as Record<string, unknown>),
  title: "Fix",
});

// Served the way `/meta` serves it: `db.default*` survives the whitelist.
const served = deserializeServedType(serializeMetaType(DbdTicket));

describe.each([
  ["compiled", DbdTicket],
  ["served", served],
] as const)("create form over the %s type (since 0.1.206)", (_, type) => {
  // WHY: one rule — `@atscript/db` makes `@db.default*` fields optional on insert; the form mirrors it.
  it("every @db.default* field is optional, and the type is left as it is", () => {
    const def = createFormDef(type);
    expect(optionalPaths(def)).toEqual(FILLED);
    // a view of the type's prop: same metadata, the type's own prop unchanged
    const id = field(def, "ID").prop;
    expect(id.metadata).toBe(propOf(type, "ID").metadata);
    expect(propOf(type, "ID").optional).toBeFalsy();
    expect(id.validator().validate(undefined, true)).toBe(true);
  });

  it("a new form leaves them unset — a form default still applies", () => {
    // WHY: the reported bug — a hidden uuid key started at "" and failed validation unseen.
    expect(createFormData(type).value).toEqual({ title: "", source: "web" });
  });

  it("left empty they pass, and emptied they are unset again", () => {
    const def = createFormDef(type);
    expect(getFormValidator(def)({ data: newRow(type) })).toEqual({});
    for (const path of FILLED) {
      expect([path, emptiedValue(field(def, path))]).toEqual([path, undefined]);
    }
  });
});

describe("create form: fields the database fills", () => {
  it("a value the user fills in is validated and kept", () => {
    const validate = getFormValidator(createFormDef(DbdTicket));
    expect(validate({ data: { ...newRow(DbdTicket), ID: "not-a-uuid" } }).ID).toBeDefined();
    expect(validate({ data: { ...newRow(DbdTicket), createdAt: "now" } }).createdAt).toBeDefined();
    const filled = { ...newRow(DbdTicket), ID: UUID, code: "y", priority: "high", active: false };
    expect(validate({ data: filled })).toEqual({});
  });

  it("an auto-increment number key: unset, valid and left out", () => {
    const def = createFormDef(DbdCounter);
    expect(optionalPaths(def)).toEqual(["id"]);
    const data = { ...createFormData(DbdCounter).value, name: "A" };
    expect(data).toEqual({ name: "A" });
    expect(getFormValidator(def)({ data })).toEqual({});
    expect(emptiedValue(field(def, "id"))).toBeUndefined();
  });

  // WHY: a new form sent the version 0 of an input nobody filled in, and an insert stores it.
  it("the version of the row: a new form has none, and is valid without", () => {
    const { value } = createFormData(RenamedVersionForm);
    expect(value).toEqual({ name: "" });
    for (const versionColumn of [undefined, false] as const) {
      const def = createFormDef(RenamedVersionForm, { versionColumn });
      expect(getFormValidator(def)({ data: { name: "A" } })).toEqual({});
    }
  });

  it('a prefilled "" key is dropped as the data arrives', () => {
    // WHY: data a caller prepared itself (an older `createFormData`) must not block the save.
    const def = createFormDef(DbdTicket);
    const value = { ...newRow(DbdTicket), ID: "" };
    normalizeLoadedEmpty(def, value);
    expect("ID" in value).toBe(false);
    expect(getFormValidator(def)({ data: value })).toEqual({});
  });

  it("any @db.default.* key counts, on the field or the value member of T | null", () => {
    const withKey = (key: string) =>
      defineAnnotatedType()
        .designType("string")
        .annotate(key as never, true as never).$type;
    for (const key of ["db.default", "db.default.store", "db.default.uuid"]) {
      expect([key, isDbDefaulted(withKey(key))]).toEqual([key, true]);
    }
    expect(isDbDefaulted(withKey("db.defaults"))).toBe(false);
    expect(isDbDefaulted(propOf(StampedRow, "touchedAt"))).toBe(true);
    // a field reference keeps the referenced field's union to itself
    expect(isDbDefaulted(propOf(StampedRow, "refTouched"))).toBe(false);
  });

  // WHY: the same places `@atscript/db` fills a default on insert, as the edit form's update stamps.
  it("at any depth, but not below a tuple or a union of several types, nor an array element", () => {
    const def = createFormDef(StampedRow);
    expect(optionalPaths(def)).toEqual([
      "updatedAt",
      "trace.updatedAt",
      "touchedAt",
      "stamps",
      "refTouched",
      "stampedAudit",
    ]);
    const audit = field(def, "audit") as FormObjectFieldDef;
    expect(audit.objectDef.fields[0]!.prop.optional).toBe(true);
    const lines = field(def, "lines") as FormArrayFieldDef;
    const item = (lines.itemField as FormObjectFieldDef).objectDef.fields;
    expect(item.map((f) => [f.path, !!f.prop.optional])).toEqual([
      ["qty", false],
      ["updatedAt", true],
    ]);
    const pair = field(def, "pair") as FormTupleFieldDef;
    expect(pair.itemFields[0]!.prop.optional).toBeFalsy();
    const either = field(def, "either") as FormUnionFieldDef;
    expect(either.unionVariants[0]!.def!.fields[0]!.prop.optional).toBeFalsy();
    const stamps = field(def, "stamps") as FormArrayFieldDef;
    expect(stamps.itemField.prop.optional).toBeFalsy();
    // and a new form leaves the top-level and inline ones unset, the tuple's value is built —
    // its stamp position unset as a date input (since 0.1.211)
    const data = createFormData(StampedRow).value;
    expect(Object.keys(data)).not.toContain("updatedAt");
    expect(data.trace).toEqual({});
    expect(data.pair).toStrictEqual([undefined, ""]);
    // the union's stamp is unset as a date input (since 0.1.209); a field the database
    // fills keeps its seed there
    expect(data.either).toEqual({});
    const coded = defineAnnotatedType("object").prop("code", propOf(DbdTicket, "code")).$type;
    const union = defineAnnotatedType("union").item(coded).item(propOf(StampedRow, "name"));
    const row = defineAnnotatedType("object").prop("either", union.$type).$type;
    expect(createFormData(row).value).toEqual({ either: { code: "" } });
  });
});

describe("edit form: unchanged", () => {
  // WHY: the key is the stored row's on an edit form — required and validated as before.
  it("the fields stay the type's own, and an emptied key fails", () => {
    const def = createFormDef(DbdTicket, { mode: "edit" });
    expect(optionalPaths(def)).toEqual([]);
    expect(field(def, "ID").prop).toBe(propOf(DbdTicket, "ID"));
    const row = { ...newRow(DbdTicket), ID: "", createdAt: 1, code: "x", priority: "low" };
    expect(Object.keys(getFormValidator(def)({ data: { ...row, active: true } }))).toEqual(["ID"]);
  });
});
