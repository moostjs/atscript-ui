import { defineAnnotatedType, type TAtscriptAnnotatedType } from "@atscript/typescript/utils";
import {
  META_LABEL,
  UI_FORM_DISABLED,
  UI_FORM_FN_DISABLED,
  UI_FORM_FN_HIDDEN,
  UI_FORM_FN_LABEL,
  UI_FORM_FN_OPTIONS,
  UI_FORM_HIDDEN,
  createFormDef,
  getResolver,
  resolveFieldProp,
  resolveFormProp,
} from "@atscript/ui";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DynamicFieldResolver, buildFieldEntry } from "./dynamic-resolver";
import { compileFieldFn, compileTopFn, compileValidatorFn } from "./fn-compiler";
import { installDynamicResolver } from "../index";
import type { TFnScope } from "./types";

// ── fn-compiler ──────────────────────────────────────────────

describe("fn-compiler", () => {
  it("compileFieldFn compiles and executes a field-level function", () => {
    const fn = compileFieldFn<string>("(v) => v + '!'");
    const result = fn({ v: "hello", data: {}, context: {}, entry: undefined });
    expect(result).toBe("hello!");
  });

  it("compileFieldFn provides data and context in scope", () => {
    const fn = compileFieldFn<string>("(v, data, ctx) => data.name + ' ' + ctx.role");
    const result = fn({
      v: undefined,
      data: { name: "Alice" },
      context: { role: "admin" },
      entry: undefined,
    });
    expect(result).toBe("Alice admin");
  });

  // WHY: a scope without `v` or `entry`, both optional in its type, threw "entry is not defined".
  it.each([compileFieldFn, compileValidatorFn])(
    "%o takes a scope without `v` and `entry`",
    (compile) => {
      const fn = compile("(v, data, ctx, entry) => `${v} ${entry} ${data.name}`");
      expect(fn({ data: { name: "Ann" }, context: {} })).toBe("undefined undefined Ann");
      expect(fn({ v: 1, data: { name: "Ann" }, context: {}, t: (id) => id })).toBe(
        "1 undefined Ann",
      );
    },
  );

  it("compileFieldFn caches compiled functions", () => {
    const fn1 = compileFieldFn("(v) => v");
    const fn2 = compileFieldFn("(v) => v");
    // Same fn string → same function reference (compiled once, cached)
    expect(fn1).toBe(fn2);
  });

  it("compiled functions run in the deserialize-fn sandbox", () => {
    const fn = compileFieldFn<unknown[]>(
      "(v, data) => [typeof window, typeof process, typeof Math, data.n, v]",
    );
    const scope = { v: "x", data: { n: 1 }, context: {}, entry: undefined };
    expect(fn(scope)).toEqual(["object", "object", "object", 1, "x"]);
    expect(compileTopFn("() => { data = null; return data }")(scope)).toEqual({ n: 1 });
  });

  it("compileTopFn compiles a form-level function", () => {
    const fn = compileTopFn<number>("(data) => data.items.length");
    const result = fn({ data: { items: [1, 2, 3] }, context: {}, entry: undefined });
    expect(result).toBe(3);
  });

  it("compileValidatorFn returns true for valid", () => {
    const fn = compileValidatorFn("(v) => v.length > 0 ? true : 'Required'");
    expect(fn({ v: "ok", data: {}, context: {}, entry: undefined })).toBe(true);
  });

  it("compileValidatorFn returns error string for invalid", () => {
    const fn = compileValidatorFn("(v) => v.length > 0 ? true : 'Required'");
    expect(fn({ v: "", data: {}, context: {}, entry: undefined })).toBe("Required");
  });
});

// ── DynamicFieldResolver ─────────────────────────────────────

describe("DynamicFieldResolver", () => {
  beforeAll(() => {
    installDynamicResolver();
  });

  afterAll(() => {
    installDynamicResolver(); // keep dynamic resolver active (tests are isolated)
  });

  it("installDynamicResolver replaces the active resolver", () => {
    expect(getResolver()).toBeInstanceOf(DynamicFieldResolver);
  });

  it("resolves static field props", () => {
    const prop = defineAnnotatedType().designType("string").$type;
    prop.metadata.set(UI_FORM_DISABLED as keyof AtscriptMetadata, true as never);

    const result = resolveFieldProp<boolean>(
      prop,
      UI_FORM_FN_DISABLED,
      UI_FORM_DISABLED,
      { v: undefined, data: {}, context: {}, entry: undefined },
      { staticAsBoolean: true },
    );
    expect(result).toBe(true);
  });

  it("resolves dynamic field props via fn compilation", () => {
    const prop = defineAnnotatedType().designType("string").$type;
    prop.metadata.set(
      UI_FORM_FN_HIDDEN as keyof AtscriptMetadata,
      "(v, data) => data.hideAll" as never,
    );

    const result = resolveFieldProp<boolean>(prop, UI_FORM_FN_HIDDEN, UI_FORM_HIDDEN, {
      v: undefined,
      data: { hideAll: true },
      context: {},
      entry: undefined,
    });
    expect(result).toBe(true);
  });

  it("fn key takes priority over static key", () => {
    const prop = defineAnnotatedType().designType("string").$type;
    prop.metadata.set(UI_FORM_DISABLED as keyof AtscriptMetadata, true as never);
    prop.metadata.set(UI_FORM_FN_DISABLED as keyof AtscriptMetadata, "(v, data) => false" as never);

    const result = resolveFieldProp<boolean>(prop, UI_FORM_FN_DISABLED, UI_FORM_DISABLED, {
      v: undefined,
      data: {},
      context: {},
      entry: undefined,
    });
    expect(result).toBe(false);
  });

  it("resolves form-level props via compileTopFn", () => {
    const type = defineAnnotatedType("object").prop(
      "name",
      defineAnnotatedType().designType("string").$type,
    ).$type;
    type.metadata.set(
      UI_FORM_FN_LABEL as keyof AtscriptMetadata,
      "(data) => 'Edit ' + data.name" as never,
    );

    const result = resolveFormProp<string>(type, UI_FORM_FN_LABEL, META_LABEL, {
      data: { name: "User" },
      context: {},
      entry: undefined,
    });
    expect(result).toBe("Edit User");
  });

  it("hasComputedAnnotations detects ui.form.fn.* keys", () => {
    const prop = defineAnnotatedType().designType("string").$type;
    expect(getResolver().hasComputedAnnotations(prop)).toBe(false);

    prop.metadata.set(UI_FORM_FN_HIDDEN as keyof AtscriptMetadata, "(v) => false" as never);
    expect(getResolver().hasComputedAnnotations(prop)).toBe(true);
  });
});

// ── buildFieldEntry ──────────────────────────────────────────

/** The field a form of `prop`'s type renders. */
const fieldOf = (prop: TAtscriptAnnotatedType) => createFormDef(prop).rootField;

describe("buildFieldEntry", () => {
  beforeAll(() => {
    installDynamicResolver();
  });

  it("builds entry with static constraints", () => {
    const prop = defineAnnotatedType().designType("string").$type;
    prop.metadata.set(UI_FORM_DISABLED as keyof AtscriptMetadata, true as never);

    const baseScope: TFnScope = { v: "test", data: {}, context: {}, entry: undefined };
    const scope = buildFieldEntry(fieldOf(prop), baseScope, "name");

    expect(scope.entry).toBeDefined();
    expect(scope.entry!.field).toBe("name");
    expect(scope.entry!.name).toBe("name");
    expect(scope.entry!.type).toBe("text");
    expect(scope.entry!.disabled).toBe(true);
  });

  it("builds entry with dynamic constraints", () => {
    const prop = defineAnnotatedType().designType("string").$type;
    prop.metadata.set(
      UI_FORM_FN_DISABLED as keyof AtscriptMetadata,
      "(v, data) => data.lockAll" as never,
    );

    const baseScope: TFnScope = {
      v: "test",
      data: { lockAll: true },
      context: {},
      entry: undefined,
    };
    const scope = buildFieldEntry(fieldOf(prop), baseScope, "field1");

    expect(scope.entry!.disabled).toBe(true);
  });

  it("respects override opts", () => {
    const prop = defineAnnotatedType().designType("string").$type;

    const baseScope: TFnScope = { v: "test", data: {}, context: {}, entry: undefined };
    const scope = buildFieldEntry(fieldOf(prop), baseScope, "myField", {
      disabled: false,
      hidden: true,
    });

    expect(scope.entry!.name).toBe("myField");
    expect(scope.entry!.type).toBe("text");
    expect(scope.entry!.disabled).toBe(false);
    expect(scope.entry!.hidden).toBe(true);
  });

  it("resolves options into entry via full scope", () => {
    const prop = defineAnnotatedType().designType("string").$type;
    prop.metadata.set(
      UI_FORM_FN_OPTIONS as keyof AtscriptMetadata,
      "(v, data, ctx, entry) => ['a', 'b', 'c']" as never,
    );

    const baseScope: TFnScope = { v: "test", data: {}, context: {}, entry: undefined };
    const scope = buildFieldEntry(fieldOf(prop), baseScope, "choice");

    expect(scope.entry!.options).toEqual(["a", "b", "c"]);
  });

  // WHY: a label that reads neither was gone with them.
  it("runs the functions of the state and the options when they are asked for", () => {
    const prop = defineAnnotatedType().designType("string").$type;
    for (const key of [UI_FORM_FN_DISABLED, UI_FORM_FN_OPTIONS]) {
      prop.metadata.set(key as keyof AtscriptMetadata, "(v, data) => data.none.at" as never);
    }
    const baseScope: TFnScope = { v: "", data: {}, context: {}, entry: undefined };
    const { entry } = buildFieldEntry(fieldOf(prop), baseScope, "name");
    expect(entry).toMatchObject({ field: "name", hidden: false, readonly: false });
    expect(() => entry!.disabled).toThrow("at");
    expect(() => entry!.options).toThrow("at");
  });

  it("extracts name from dotted path", () => {
    const prop = defineAnnotatedType().designType("string").$type;

    const baseScope: TFnScope = { v: "", data: {}, context: {}, entry: undefined };
    const scope = buildFieldEntry(fieldOf(prop), baseScope, "address.city");

    expect(scope.entry!.name).toBe("city");
    expect(scope.entry!.field).toBe("address.city");
  });
});
