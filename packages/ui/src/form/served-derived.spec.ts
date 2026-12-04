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
import { omitDerivedFields } from "./omit-derived";
import type { FormDef, FormObjectFieldDef } from "./types";
import { createFieldValidator, getFormValidator } from "./validate";

/**
 * A `@db.view.writable` view as `/meta` serves it (`@atscript/db` 0.1.209): the
 * fields a write drops are listed `readOnly` in `meta.fields` — the view's own
 * join column `ownerName`, the `@db.compute` `remaining` (served with
 * `db.compute: true`) and the `@db.compute.host` `ownerBadge` (served with
 * `db.compute.host: ["ownerId"]`). The served type carries no injected
 * `@meta.readonly`; the table's own `@meta.readonly` `createdBy` (a display
 * flag of the model) rides along.
 */
const served = deserializeServedType(serializeMetaType(WvTicketRow));
const metaFields: NonNullable<CreateFormDefOptions["metaFields"]> = {
  id: {},
  title: {},
  ownerId: {},
  estimate: {},
  spent: {},
  createdBy: {},
  ownerName: { readOnly: true },
  remaining: { readOnly: true },
  ownerBadge: { readOnly: true },
};
const DERIVED = ["ownerName", "remaining", "ownerBadge"];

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
const pathsOf = (def: FormDef) => def.fields.filter((f) => f.derived).map((f) => f.path);
const derivedOf = (mode: "create" | "edit") => pathsOf(createFormDef(served, { metaFields, mode }));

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

describe("served readOnly fields are derived (since 0.1.205)", () => {
  it("the served type carries the compute markers and no injected @meta.readonly", () => {
    // WHY: `readOnly` comes from `meta.fields` now; a model's own `@meta.readonly` still rides along.
    const props = (served.type as { props: Map<string, TAtscriptAnnotatedType> }).props;
    expect(props.get("ownerName")!.metadata.has("meta.readonly")).toBe(false);
    expect(props.get("createdBy")!.metadata.get("meta.readonly")).toBe(true);
    expect(props.get("remaining")!.metadata.get("db.compute" as never)).toBe(true);
    expect(props.get("ownerBadge")!.metadata.get("db.compute.host" as never)).toEqual(["ownerId"]);
  });

  it.each(["create", "edit"] as const)("%s form: every readOnly field is derived", (mode) => {
    // WHY: one rule — `fields[p].readOnly` → derived (never sent, never validated).
    expect(derivedOf(mode)).toEqual(DERIVED);
  });

  it("db.compute / db.compute.host need no metaFields — the served type carries them", () => {
    const paths = createFormDef(served)
      .fields.filter((f) => f.derived)
      .map((f) => f.path);
    expect(paths).toEqual(["remaining", "ownerBadge"]);
  });

  it("create form: no readOnly field is required or validated; the model's own @meta.readonly one is", () => {
    // WHY: a user-authored `@meta.readonly` is a display flag — validated and sent like any field.
    const validate = getFormValidator(createFormDef(served, { metaFields }));
    // `remaining` is a required non-optional readOnly field, left out
    expect(
      validate({ data: { id: 1, title: "Fix", estimate: 3, spent: 1, createdBy: "ann" } }),
    ).toEqual({});
    // `createdBy` (`@meta.required`) and the user's own required field still fail
    expect(Object.keys(validate({ data: { id: 1, estimate: 3, spent: 1 } }))).toEqual([
      "title",
      "createdBy",
    ]);
  });

  it("edit form: a loaded readOnly value is never validated, even one its own rules reject", () => {
    const def = createFormDef(served, { metaFields, mode: "edit" });
    const validate = getFormValidator(def);
    // `ownerName` is `WvUser.name` (`@expect.minLength 3`), `remaining` a number
    const row = { id: 1, title: "Fix", estimate: 3, spent: 1, createdBy: "ann" };
    expect(validate({ data: { ...row, ownerName: "Al", remaining: "x", ownerBadge: 1 } })).toEqual(
      {},
    );
    // the per-field validators (live errors) agree on the annotation-marked ones
    for (const path of ["remaining", "ownerBadge"]) {
      expect(createFieldValidator(def.flatMap.get(path)!)("x" as never)).toBe(true);
    }
  });

  it("edit form: a readOnly field is never sent, even changed", () => {
    // WHY: the server drops the key — the patch and the change list leave it out.
    const def = createFormDef(served, { metaFields, mode: "edit" });
    const after = { ...before, title: "Fixed", ownerName: "Bob", remaining: 5, ownerBadge: "B" };
    const r = buildFormDiff(def, wrap(before), wrap(after));
    expect(r.changes.map((c) => c.path)).toEqual(["title"]);
    expect(r.patch).toEqual({ title: "Fixed" });
  });

  it("a create / update payload leaves the readOnly fields out (omitDerivedFields)", () => {
    // WHY: the server drops them; a whole-record update or a create never carries them.
    for (const mode of ["create", "edit"] as const) {
      const def = createFormDef(served, { metaFields, mode });
      const payload = omitDerivedFields(def, before);
      expect(Object.keys(payload).toSorted()).toEqual([
        "createdBy",
        "estimate",
        "id",
        "spent",
        "title",
      ]);
      expect(before.ownerName).toBe("Ann"); // the form data is untouched
    }
    const nothing = { id: 1, title: "Fix" };
    expect(omitDerivedFields(createFormDef(served, { metaFields }), nothing)).toBe(nothing);
  });

  it("edit form: the model's own @meta.readonly field set by code is sent", () => {
    // WHY: a model's own `@meta.readonly` is a display flag — it does not stop a write.
    const def = createFormDef(served, { metaFields, mode: "edit" });
    const r = buildFormDiff(def, wrap(before), wrap({ ...before, createdBy: "bob" }));
    expect(r.changes.map((c) => c.path)).toEqual(["createdBy"]);
    expect(r.patch).toEqual({ createdBy: "bob" });
  });

  it("without metaFields nothing marks the served join column", () => {
    // WHY: a served type is no compiled writable view; `readOnly` alone says which fields a write drops.
    const def = createFormDef(served, { mode: "edit" });
    expect(def.fields.find((f) => f.path === "ownerName")!.derived).toBeUndefined();
    expect(def.fields.find((f) => f.path === "createdBy")!.derived).toBeUndefined();
  });

  it("the leaves of a readOnly object rendered inline are derived with it", () => {
    // WHY: `readOnly` fields are top-level; the form renders an unlabelled object as dotted leaves.
    const type = defineAnnotatedType("object")
      .prop("address", defineAnnotatedType("object").prop("city", text()).$type)
      .prop("code", text(["meta.readonly", true])).$type;
    const def = createFormDef(type, {
      metaFields: { address: { readOnly: true }, code: {} },
      mode: "edit",
    });
    expect(def.fields.map((f) => [f.path, !!f.derived])).toEqual([
      ["address.city", true],
      ["code", false],
    ]);
  });

  describe("a labelled object field: /meta lists its leaves only", () => {
    // A writable view's own `@meta.label 'Owner address' ownerAddress?: User.address`
    // renders as ONE field at `ownerAddress`; `/meta` has no entry for it.
    const addressType = defineAnnotatedType("object").prop("city", text()).prop("zip", text());
    addressType.annotate("meta.label" as never, "Owner address" as never);
    const address = addressType.optional().$type;
    const type = defineAnnotatedType("object")
      .prop("title", text())
      .prop("ownerAddress", address).$type;
    const row = { title: "Fix", ownerAddress: { city: "Paris", zip: "75001" } };

    it("is derived when every leaf under it is readOnly: never sent, never validated", () => {
      // WHY: else the field is editable and patched, and the server drops the edit.
      const metaFields = {
        title: {},
        "ownerAddress.city": { readOnly: true },
        "ownerAddress.zip": { readOnly: true },
      };
      const def = createFormDef(type, { metaFields, mode: "edit" });
      expect(def.fields.map((f) => [f.path, f.type, !!f.derived])).toEqual([
        ["title", "text", false],
        ["ownerAddress", "object", true],
      ]);
      const after = { ...row, title: "Fixed", ownerAddress: { city: "Lyon", zip: "69001" } };
      expect(buildFormDiff(def, wrap(row), wrap(after)).patch).toEqual({ title: "Fixed" });
      expect(omitDerivedFields(def, after)).toEqual({ title: "Fixed" });
      const create = createFormDef(type, { metaFields });
      expect(getFormValidator(create)({ data: { title: "Fix", ownerAddress: {} } })).toEqual({});
    });

    // WHY: its fields were not derived themselves: a renderer validated each one live although
    // the object is never validated.
    it("every field inside it is derived too", () => {
      const metaFields = {
        title: {},
        "ownerAddress.city": { readOnly: true },
        "ownerAddress.zip": { readOnly: true },
      };
      const owner = createFormDef(type, { metaFields }).fields[1] as FormObjectFieldDef;
      expect(owner.objectDef.fields.map((f) => [f.path, f.derived])).toEqual([
        ["city", true],
        ["zip", true],
      ]);
    });

    it("stays editable when only some leaves are readOnly", () => {
      // WHY: a permission layer may mark one leaf; the rest of the object is the caller's to write.
      const metaFields = {
        title: {},
        "ownerAddress.city": { readOnly: true },
        "ownerAddress.zip": {},
      };
      const def = createFormDef(type, { metaFields, mode: "edit" });
      expect(def.fields.find((f) => f.path === "ownerAddress")!.derived).toBeUndefined();
    });
  });
});

describe("a served readOnly field the form writes stays the form's", () => {
  const form = defineAnnotatedType("object")
    .prop("city", city)
    // a pick fills it (since 0.1.191: written and sent; the server drops the key)
    .prop("cityName", text())
    // computed by the form
    .prop("total", text(["ui.form.fn.value", "(v, data) => data.city"]))
    // editable when a fn says so
    .prop("note", text(["ui.form.fn.readonly", "(v, data) => !data.city"]))
    .prop("shown", text()).$type;
  const metaFields = {
    city: {},
    cityName: { readOnly: true },
    total: { readOnly: true },
    note: { readOnly: true },
    shown: { readOnly: true },
  };

  it("a fill target, a fn.value field and a fn.readonly field are not derived", () => {
    // WHY: otherwise the pick's fill is dropped and the text next to a code stops updating.
    const def = createFormDef(form, { metaFields, mode: "edit" });
    expect(def.fields.filter((f) => f.derived).map((f) => f.path)).toEqual(["shown"]);
    expect(def.fields.find((f) => f.path === "city")!.valueHelpInfo!.fill).toEqual([
      { local: "cityName", target: "name" },
    ]);
  });

  it("the patch carries the filled one, never the other readOnly one", () => {
    const def = createFormDef(form, { metaFields, mode: "edit" });
    const r = buildFormDiff(
      def,
      wrap({ city: "PAR", cityName: "Paris", shown: "a" }),
      wrap({ city: "LYS", cityName: "Lyon", shown: "b" }),
    );
    expect(r.patch).toEqual({ city: "LYS", cityName: "Lyon" });
  });
});

describe("a compiled writable view's own fields are derived (since 0.1.204)", () => {
  it.each(["create", "edit"] as const)(
    "%s form: only the view's own fields are derived",
    (mode) => {
      // WHY: no `/meta` here, but the type itself says which fields are the
      // view's own (its controller drops them from every write); the fields it
      // inherits from its table are written through.
      const def = createFormDef(WvTicketRow, { mode });
      expect(pathsOf(def)).toEqual(["ownerName", "remaining", "ownerBadge"]);
    },
  );

  it("buildFormDiff never sends the join column, even changed", () => {
    // WHY: the type knows it is the view's own, as `/meta` would say with `readOnly`.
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

  it("with metaFields as well, the same fields are derived — the table's createdBy is not", () => {
    // WHY: the compiled type and `/meta` agree; a model's own `@meta.readonly` is no `readOnly`.
    const def = createFormDef(WvTicketRow, { metaFields, mode: "edit" });
    expect(pathsOf(def)).toEqual(DERIVED);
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
    expect(pathsOf(def)).toEqual(["ownerName", "remaining", "ownerBadge"]);
    const after = { ...before, title: "Fixed", estimate: 5, ownerName: "Bob" };
    expect(buildFormDiff(def, wrap(before), wrap(after)).patch).toEqual({
      title: "Fixed",
      estimate: 5,
    });
  });

  it("a view that is not writable and a plain table are unchanged", () => {
    // WHY: only a writable view drops its own fields from a write it accepts.
    expect(pathsOf(createFormDef(WvTicketReport, { mode: "edit" }))).toEqual([]);
    expect(pathsOf(createFormDef(WvTicket, { mode: "edit" }))).toEqual([]);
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
    expect(pathsOf(createFormDef(view, { mode: "edit" }))).toEqual(["shown"]);
  });
});
