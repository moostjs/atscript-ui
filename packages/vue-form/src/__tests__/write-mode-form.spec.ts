import { describe, expect, it } from "vitest";
import { serializeAnnotatedType } from "@atscript/typescript/utils";
import { deserializeServedType } from "@atscript/ui";
import { nextTick } from "vue";
import type { AsFormExposed } from "../components/types";
import { createDefaultTypes } from "../composables/create-default-types";
import { mountForm, numberProp, objectType, recorder, stringProp } from "./helpers";

describe("a form per write mode (since 0.1.209)", () => {
  const type = objectType({
    title: stringProp(),
    orderType: stringProp({ "db.writable.create": true }),
    approvedBy: stringProp({ "db.writable.update": true }),
  });
  const data = { title: "Rush", orderType: "rush", approvedBy: "ann" };

  // WHY: the def carries it to any control — a custom one is read-only where the form's write may
  // not set its field (the server drops or refuses it), and the submit leaves that field out.
  it.each([
    ["create", "approvedBy", { title: "Rush", orderType: "rush" }],
    ["edit", "orderType", { title: "Rush", approvedBy: "ann" }],
  ] as const)(
    "%s form: a custom control of %s is read-only and the field is not sent",
    (mode, locked, sent) => {
      const seen: Record<string, Record<string, unknown>> = {};
      const { wrapper } = mountForm(type, {
        types: { ...createDefaultTypes(), text: recorder(seen) },
        defOptions: { mode },
        initialValue: { ...data },
      });
      for (const name of ["title", "orderType", "approvedBy"]) {
        expect([name, seen[name]!.readonly]).toEqual([name, name === locked]);
      }
      expect((wrapper.vm as unknown as AsFormExposed).submit()).toEqual({ ok: true, data: sent });
    },
  );
});

const row = () => ({
  title: "Box",
  shipTo: { street: "Main 1", city: "Oslo" },
  approval: { by: "ann", level: 2 },
});

const shipment = objectType({
  title: stringProp(),
  shipTo: objectType({ street: stringProp(), city: stringProp() }, { "db.writable.create": true }),
  approval: objectType({ by: stringProp(), level: numberProp() }, { "db.writable.update": true }),
});

describe.each([
  ["compiled", shipment],
  ["served", deserializeServedType(serializeAnnotatedType(shipment))],
] as const)("a flagged object rendered inline over the %s type (since 0.1.209)", (_, type) => {
  const leaves = { shipTo: ["street", "city"], approval: ["by", "level"] };

  // WHY: its leaves carry no flag — they stayed editable, a change to one was in the patch, and it was sent.
  it.each([
    ["create", "approval", "shipTo"],
    ["edit", "shipTo", "approval"],
  ] as const)(
    "%s form: the leaves of %s are read-only, out of the patch and never sent",
    async (mode, locked, open) => {
      const seen: Record<string, Record<string, unknown>> = {};
      const control = recorder(seen);
      const { wrapper, formData } = mountForm(type, {
        types: { ...createDefaultTypes(), text: control, number: control },
        defOptions: { mode },
        initialValue: row(),
        trackChanges: true,
      });
      for (const name of leaves[locked]) expect([name, seen[name]!.readonly]).toEqual([name, true]);
      for (const name of leaves[open]) expect([name, seen[name]!.readonly]).toEqual([name, false]);

      // A value set anyway (a script, a custom control) — partial, so it would not validate.
      formData.value.title = "Crate";
      formData.value[locked] = { [leaves[locked][0]!]: "x" };
      await nextTick();
      const vm = wrapper.vm as unknown as AsFormExposed;
      expect(vm.getPatch()).toEqual({ title: "Crate" });
      const { [locked]: _locked, ...sent } = { ...row(), title: "Crate" };
      expect(vm.submit()).toEqual({ ok: true, data: sent });
    },
  );
});
