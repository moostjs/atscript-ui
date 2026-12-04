import { describe, expect, it } from "vitest";
import { serializeMetaType } from "@atscript/db/meta";
import type { TAtscriptAnnotatedType } from "@atscript/typescript/utils";
import { WlOrder, WlShipment } from "../__tests__/fixtures/write-lifecycle.as";
import { deserializeServedType } from "../i18n/model-texts";
import { createFormDef } from "./create-form-def";
import { buildFormDiff } from "./diff";
import { formPayload } from "./omit-derived";
import { createFormData } from "./path-utils";
import type { FormDef, FormObjectFieldDef } from "./types";
import { createFieldValidator, getFormValidator, isFieldRequired } from "./validate";

const derivedPaths = (def: FormDef) => def.fields.filter((f) => f.derived).map((f) => f.path);
const wrap = <T>(value: T) => ({ value });
/** `type` compiled and served the way `/meta` serves it: both flags survive the whitelist (`@atscript/db` 0.1.213). */
const compiledAndServed = (type: TAtscriptAnnotatedType): [string, TAtscriptAnnotatedType][] => [
  ["compiled", type],
  ["served", deserializeServedType(serializeMetaType(type))],
];
/** A resolver giving every text property `"x"`. */
const text = (prop: TAtscriptAnnotatedType) =>
  prop.type.kind === "" && prop.type.designType === "string" ? "x" : undefined;
const row = { id: 1, title: "Rush", orderType: "rush", approvedBy: "ann", approvalLevel: 2 };

describe.each(compiledAndServed(WlOrder))(
  "a form per write mode over the %s type (since 0.1.209)",
  (_, type) => {
    const create = createFormDef(type);
    const edit = createFormDef(type, { mode: "edit" });

    // WHY: a create form offered the update-only fields and an edit form the create-only one —
    // a write the server drops, or refuses (`FIELD_NOT_WRITABLE`).
    it("holds the fields its write may not set read-only: update-only on create, create-only on edit", () => {
      expect(derivedPaths(create)).toEqual(["approvedBy", "approvalLevel"]);
      expect(derivedPaths(edit)).toEqual(["orderType"]);
    });

    // WHY: one machinery with the other server-owned fields — never in a payload, never a change.
    it("never sends them: the create payload, the edit payload and the edit patch", () => {
      expect(formPayload(create, row)).toEqual({ id: 1, title: "Rush", orderType: "rush" });
      const { orderType: _o, ...editable } = row;
      expect(formPayload(edit, row)).toEqual(editable);
      const after = { ...row, title: "Slow", orderType: "slow", approvedBy: "bob" };
      const diff = buildFormDiff(edit, wrap(row), wrap(after));
      expect(diff.changes.map((c) => c.path)).toEqual(["title", "approvedBy"]);
      expect(diff.patch).toEqual({ title: "Slow", approvedBy: "bob" });
    });

    // WHY: a required update-only field (no default) blocked a create form the insert leaves it out of.
    it("a new record starts without the update-only fields, which are never required nor validated", () => {
      const seed = createFormData(type).value as Record<string, unknown>;
      expect(seed).toStrictEqual({ id: 0, title: "", orderType: "" });
      expect(getFormValidator(create)({ data: seed })).toEqual({});
      const level = create.fields.find((f) => f.path === "approvalLevel")!;
      expect(isFieldRequired(level)).toBe(false);
      // on an edit form it is an ordinary field: marked and validated
      const editLevel = edit.fields.find((f) => f.path === "approvalLevel")!;
      expect(isFieldRequired(editLevel, { edit: true })).toBe(true);
      expect(createFieldValidator(editLevel.prop)(null)).toBe("Must not be empty");
    });

    // WHY: an update-only field's default (`@meta.default`, a resolver's value) seeded a new record, which a create then sent.
    it("no default seeds an update-only field of a new record", () => {
      expect(createFormData(type, text).value).toStrictEqual({ id: 0, title: "x", orderType: "x" });
    });
  },
);

const shipment = {
  id: 1,
  title: "Box",
  shipTo: { street: "Main 1", city: "Oslo" },
  approval: { by: "ann", level: 2 },
};

describe.each(compiledAndServed(WlShipment))(
  "a flagged object over the %s type (since 0.1.209)",
  (_, type) => {
    // WHY: an object rendered inline left its leaves editable and sent — they do not carry its flag.
    it.each([
      ["create", "approval", ["id", "title", "shipTo.street", "shipTo.city", "approval"]],
      ["edit", "shipTo", ["id", "title", "shipTo", "approval.by", "approval.level"]],
    ] as const)(
      "%s form: %s is one read-only section — never sent, never a change, never validated",
      (mode, locked, paths) => {
        const def = createFormDef(type, { mode });
        expect(def.fields.map((f) => f.path)).toEqual(paths);
        expect(derivedPaths(def)).toEqual([locked]);
        const { [locked]: _locked, ...sent } = shipment;
        expect(formPayload(def, shipment)).toEqual(sent);
        const after = { ...shipment, title: "Crate", [locked]: { street: "Elm 2", by: "bob" } };
        const diff = buildFormDiff(def, wrap(shipment), wrap(after));
        expect(diff.changes.map((c) => c.path)).toEqual(["title"]);
        expect(diff.patch).toEqual({ title: "Crate" });
        expect(getFormValidator(def)({ data: { ...shipment, [locked]: {} } })).toEqual({});
      },
    );

    // WHY: the fields inside the section were not derived themselves: a renderer validated each
    // one live (and marked it required) although the section is never validated.
    it.each([
      ["create", "approval"],
      ["edit", "shipTo"],
    ] as const)("%s form: every field inside %s is derived too", (mode, locked) => {
      const section = createFormDef(type, { mode }).fields.find((f) => f.path === locked)!;
      const inside = (section as FormObjectFieldDef).objectDef.fields;
      expect(inside.map((f) => [f.path, f.derived])).toEqual(
        Object.keys(shipment[locked]).map((path) => [path, true]),
      );
    });
  },
);
