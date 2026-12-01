import { describe, expect, it } from "vitest";
import { serializeMetaType } from "@atscript/db/meta";
import { defineAnnotatedType, type TAtscriptAnnotatedType } from "@atscript/typescript/utils";
import {
  WvTicket,
  WvTicketForm,
  WvTicketReport,
  WvTicketRow,
} from "../__tests__/fixtures/writable-view.as";
import { deserializeServedType } from "../i18n/model-texts";
import { createFormDef, type CreateFormDefOptions } from "./create-form-def";
import { buildFormDiff } from "./diff";
import type { FormDef } from "./types";
import { createFieldValidator, getFormValidator } from "./validate";

/**
 * A `@db.view.writable` view as `/meta` serves it: the view's own fields carry
 * `meta.readonly` (`ownerName`, a join column), `db.compute: true`
 * (`remaining`) and `db.compute.host: ["ownerId"]` (`ownerBadge`); the table's
 * own `@meta.readonly` `createdBy` rides along.
 */
const served = deserializeServedType(serializeMetaType(WvTicketRow));
const metaFields: NonNullable<CreateFormDefOptions["metaFields"]> = {
  id: {},
  title: {},
  ownerId: {},
  estimate: {},
  spent: {},
  createdBy: {},
  ownerName: {},
  remaining: { computed: true },
  ownerBadge: {},
};
const DERIVED = ["createdBy", "ownerName", "remaining", "ownerBadge"];

const before = {
  id: 1,
  title: "Fix",
  estimate: 3,
  spent: 1,
  createdBy: "ann",
  ownerName: "Ann",
  remaining: 2,
  ownerBadge: "A",
};

const wrap = <T>(value: T) => ({ value });
const pathsOf = (def: FormDef, flag: "derived" | "servedReadonly") =>
  def.fields.filter((f) => f[flag]).map((f) => f.path);
const derivedOf = (mode: "create" | "edit") =>
  pathsOf(createFormDef(served, { metaFields, mode }), "derived");

const text = (...annotations: [string, unknown][]) => {
  const t = defineAnnotatedType().designType("string");
  for (const [key, value] of annotations) t.annotate(key as never, value as never);
  return t.optional().$type;
};
/** A value-help pick that fills `cityName`. */
const city = text(
  ["ui.valueHelp", { target: { metadata: new Map([["db.http.path", "/cities"]]) }, field: "code" }],
  ["ui.valueHelp.fill", [{ local: "cityName", targetField: "name" }]],
);

describe("served view fields are derived (since 0.1.205)", () => {
  it("serves the markers the forms read", () => {
    const props = (served.type as { props: Map<string, TAtscriptAnnotatedType> }).props;
    expect(props.get("ownerName")!.metadata.get("meta.readonly")).toBe(true);
    expect(props.get("remaining")!.metadata.get("db.compute" as never)).toBe(true);
    expect(props.get("ownerBadge")!.metadata.get("db.compute.host" as never)).toEqual(["ownerId"]);
  });

  it.each(["create", "edit"] as const)("%s form: every marker makes the field derived", (mode) => {
    expect(derivedOf(mode)).toEqual(DERIVED);
  });

  it("db.compute / db.compute.host need no metaFields — the served type carries them", () => {
    const paths = createFormDef(served)
      .fields.filter((f) => f.derived)
      .map((f) => f.path);
    expect(paths).toEqual(["remaining", "ownerBadge"]);
  });

  it("create form: none of them is required or validated", () => {
    const validate = getFormValidator(createFormDef(served, { metaFields }));
    // `remaining` and `createdBy` are required non-optional fields, left out
    expect(validate({ data: { id: 1, title: "Fix", estimate: 3, spent: 1 } })).toEqual({});
    // the user's own required field still fails
    expect(Object.keys(validate({ data: { id: 1, estimate: 3, spent: 1 } }))).toEqual(["title"]);
  });

  it("edit form: a loaded value is never validated, even one its own rules reject", () => {
    const def = createFormDef(served, { metaFields, mode: "edit" });
    const validate = getFormValidator(def);
    // `ownerName` is `WvUser.name` (`@expect.minLength 3`), `remaining` a number
    const row = { id: 1, title: "Fix", estimate: 3, spent: 1, createdBy: "" };
    expect(validate({ data: { ...row, ownerName: "Al", remaining: "x", ownerBadge: 1 } })).toEqual(
      {},
    );
    // the per-field validators (live errors) agree on the annotation-marked ones
    for (const path of ["remaining", "ownerBadge"]) {
      expect(createFieldValidator(def.flatMap.get(path)!)("x" as never)).toBe(true);
    }
  });

  it("only the @meta.readonly ones are servedReadonly", () => {
    const def = createFormDef(served, { metaFields, mode: "edit" });
    expect(def.fields.filter((f) => f.servedReadonly).map((f) => f.path)).toEqual([
      "createdBy",
      "ownerName",
    ]);
  });

  it("edit form: a db.compute / db.compute.host / computed field is never sent", () => {
    const def = createFormDef(served, { metaFields, mode: "edit" });
    const after = { ...before, title: "Fixed", remaining: 5, ownerBadge: "B" };
    const r = buildFormDiff(def, wrap(before), wrap(after));
    expect(r.changes.map((c) => c.path)).toEqual(["title"]);
    expect(r.patch).toEqual({ title: "Fixed" });
  });

  it("edit form: a served @meta.readonly field set by code is sent; an unchanged one is not", () => {
    const def = createFormDef(served, { metaFields, mode: "edit" });
    // an app action sets the table's read-only `createdBy`; the view's own
    // join column `ownerName` stays as loaded
    const r = buildFormDiff(def, wrap(before), wrap({ ...before, createdBy: "bob" }));
    expect(r.changes.map((c) => c.path)).toEqual(["createdBy"]);
    expect(r.patch).toEqual({ createdBy: "bob" });
  });

  it("without metaFields a @meta.readonly field is not derived (a form over a local type)", () => {
    const def = createFormDef(served, { mode: "edit" });
    expect(def.fields.find((f) => f.path === "ownerName")!.derived).toBeUndefined();
    expect(def.fields.find((f) => f.path === "createdBy")!.derived).toBeUndefined();
  });

  it("a @meta.readonly leaf of an inline namespace object is not derived (top-level only)", () => {
    const readonlyText = defineAnnotatedType()
      .designType("string")
      .annotate("meta.readonly" as never, true as never)
      .optional().$type;
    const type = defineAnnotatedType("object")
      .prop("address", defineAnnotatedType("object").prop("city", readonlyText).$type)
      .prop("code", readonlyText).$type;
    const def = createFormDef(type, {
      metaFields: { address: {}, "address.city": {}, code: {} },
      mode: "edit",
    });
    expect(def.fields.map((f) => [f.path, !!f.derived])).toEqual([
      ["address.city", false],
      ["code", true],
    ]);
  });
});

describe("a served @meta.readonly field the form writes stays the form's", () => {
  const form = defineAnnotatedType("object")
    .prop("city", city)
    // a pick fills it (since 0.1.191: written and sent)
    .prop("cityName", text(["meta.readonly", true]))
    // computed by the form
    .prop("total", text(["meta.readonly", true], ["ui.form.fn.value", "(v, data) => data.city"]))
    // editable when a fn says so
    .prop("note", text(["meta.readonly", true], ["ui.form.fn.readonly", "(v, data) => !data.city"]))
    .prop("shown", text(["meta.readonly", true])).$type;
  const metaFields = { city: {}, cityName: {}, total: {}, note: {}, shown: {} };

  it("a fill target, a fn.value field and a fn.readonly field are not derived", () => {
    const def = createFormDef(form, { metaFields, mode: "edit" });
    expect(def.fields.filter((f) => f.derived).map((f) => f.path)).toEqual(["shown"]);
    expect(def.fields.find((f) => f.path === "city")!.valueHelpInfo!.fill).toEqual([
      { local: "cityName", target: "name" },
    ]);
  });

  it("the patch carries the filled one (and a changed served read-only one)", () => {
    const def = createFormDef(form, { metaFields, mode: "edit" });
    const r = buildFormDiff(
      def,
      wrap({ city: "PAR", cityName: "Paris", shown: "a" }),
      wrap({ city: "LYS", cityName: "Lyon", shown: "b" }),
    );
    expect(r.patch).toEqual({ city: "LYS", cityName: "Lyon", shown: "b" });
  });
});

describe("a compiled writable view's own fields are derived (since 0.1.204)", () => {
  it.each(["create", "edit"] as const)(
    "%s form: only the view's own fields are derived, not servedReadonly",
    (mode) => {
      // WHY: no `/meta` here, but the type itself says which fields are the
      // view's own (its controller drops them from every write); the fields it
      // inherits from its table are written through.
      const def = createFormDef(WvTicketRow, { mode });
      expect(pathsOf(def, "derived")).toEqual(["ownerName", "remaining", "ownerBadge"]);
      expect(pathsOf(def, "servedReadonly")).toEqual([]);
    },
  );

  it("buildFormDiff never sends the join column, even changed", () => {
    // WHY: unlike a served `@meta.readonly` field, it is known to be the view's own.
    const def = createFormDef(WvTicketRow, { mode: "edit" });
    const r = buildFormDiff(
      def,
      wrap(before),
      wrap({ ...before, title: "Fixed", ownerName: "Bob" }),
    );
    expect(r.changes.map((c) => c.path)).toEqual(["title"]);
    expect(r.patch).toEqual({ title: "Fixed" });
  });

  it("the join column is never validated", () => {
    // WHY: a loaded value the form never writes cannot block a save (`WvUser.name` wants 3+ chars).
    const validate = getFormValidator(createFormDef(WvTicketRow, { mode: "edit" }));
    expect(validate({ data: { ...before, ownerName: "Al" } })).toEqual({});
  });

  it("with metaFields as well, the join column stays plain derived", () => {
    // WHY: the type's own knowledge wins over the served marker's ambiguity.
    const def = createFormDef(WvTicketRow, { metaFields, mode: "edit" });
    expect(pathsOf(def, "derived")).toEqual(DERIVED);
    expect(pathsOf(def, "servedReadonly")).toEqual(["createdBy"]);
  });

  it("an `annotate … as` copy keeps the fields its block names editable and sent", () => {
    // WHY: the copy's block gives `title` / `estimate` nodes of its own, yet they
    // are still the table's fields (`@atscript/db` 0.1.208 reads the copy's
    // source view): a form over the copy must not lock them or leave them out of
    // the patch, while the view's own join column stays derived.
    const def = createFormDef(WvTicketForm, { mode: "edit" });
    expect(def.fields.find((f) => f.path === "title")!.prop.metadata.get("meta.label")).toBe(
      "Ticket title",
    );
    expect(pathsOf(def, "derived")).toEqual(["ownerName", "remaining", "ownerBadge"]);
    const after = { ...before, title: "Fixed", estimate: 5, ownerName: "Bob" };
    expect(buildFormDiff(def, wrap(before), wrap(after)).patch).toEqual({
      title: "Fixed",
      estimate: 5,
    });
  });

  it("a view that is not writable and a plain table are unchanged", () => {
    // WHY: only a writable view drops its own fields from a write it accepts.
    expect(pathsOf(createFormDef(WvTicketReport, { mode: "edit" }), "derived")).toEqual([]);
    expect(pathsOf(createFormDef(WvTicket, { mode: "edit" }), "derived")).toEqual([]);
  });

  it("an own field the form writes stays the form's", () => {
    // WHY: as over a served view — a pick's fill target and a form-computed field are written.
    const entry = defineAnnotatedType("object").prop("city", city).$type;
    const view = defineAnnotatedType("object")
      .prop("city", city)
      .prop("cityName", text())
      .prop("total", text(["ui.form.fn.value", "(v, data) => data.city"]))
      .prop("note", text(["ui.form.fn.readonly", "(v, data) => !data.city"]))
      .prop("shown", text())
      .annotate("db.view.for" as never, (() => entry) as never)
      .annotate("db.view.writable" as never, true as never).$type;
    expect(pathsOf(createFormDef(view, { mode: "edit" }), "derived")).toEqual(["shown"]);
  });
});
