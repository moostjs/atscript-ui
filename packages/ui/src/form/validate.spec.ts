import { describe, expect, it } from "vitest";
import {
  Validator,
  defineAnnotatedType,
  type TAtscriptAnnotatedType,
  type TValidatorPlugin,
} from "@atscript/typescript/utils";
import { DerivedRow } from "../__tests__/fixtures/create-form-def.as";
import {
  BookForm,
  ComponentPickerForm,
  DefaultedBookForm,
  EmptyDefaultPickForm,
  NewBookForm,
  PickerScopeForm,
  RequiredPickForm,
} from "../__tests__/fixtures/value-help-fk.as";
import { CountedRow, StampedRow } from "../__tests__/fixtures/update-stamps.as";
import { OptionalScalars } from "../__tests__/fixtures/optional-mode.as";
import { RequiredMarker } from "../__tests__/fixtures/required-marker.as";
import { createFormDef } from "./create-form-def";
import { createFormData } from "./path-utils";
import type { FormArrayFieldDef, FormObjectFieldDef } from "./types";
import {
  createFieldValidator,
  getDefaultValidatorPlugins,
  getFormValidator,
  keptPaths,
  setDefaultValidatorPlugins,
} from "./validate";
import type { UiT } from "../i18n/ui-texts";

// A create form: the user filled only what they own. `customerId` is a
// REQUIRED (`@meta.required`, non-optional) `@db.column.derived` field;
// `createdAt` (`@db.default.now`) and `version` (`@db.column.version`) are
// server-managed too.
const created = { id: 1, name: "Ada", payload: { customer: { id: "c1" } } };

describe("server-managed db fields", () => {
  it("a create form leaving derived / default / version empty passes the form validator", () => {
    const validate = getFormValidator(createFormDef(DerivedRow));
    // The data of a compiled type, which has no index signature, is taken as it is.
    const typed = created as unknown as DerivedRow;
    expect(validate({ data: typed })).toEqual({});
    expect(validate({ data: created })).toEqual({});
    // A derived value is never validated — `@meta.required` on "" included.
    expect(validate({ data: { ...created, customerId: "" } })).toEqual({});
  });

  it("the per-field validator passes an empty derived field", () => {
    const prop = createFormDef(DerivedRow).flatMap.get("customerId")!;
    const validate = createFieldValidator(prop);
    expect(validate(undefined)).toBe(true);
    expect(validate("")).toBe(true);
  });

  it("an ordinary required field still fails", () => {
    const validate = getFormValidator(createFormDef(DerivedRow));
    const { name: _, ...rest } = created;
    expect(Object.keys(validate({ data: rest }))).toEqual(["name"]);
  });

  it("a present @db.default value is still validated", () => {
    const validate = getFormValidator(createFormDef(DerivedRow));
    expect(Object.keys(validate({ data: { ...created, createdAt: "now" } }))).toEqual([
      "createdAt",
    ]);
  });

  it("an empty required FK still fails (the form fills it, not the server)", () => {
    const validate = getFormValidator(createFormDef(BookForm));
    expect(Object.keys(validate({ data: { title: "Dune" } }))).toEqual(["authorId"]);
  });

  it("an absent FK with a @db.default of its own passes — the database fills it (since 0.1.197)", () => {
    const def = createFormDef(DefaultedBookForm);
    const validate = getFormValidator(def);
    // `categoryId` has no db default: it still fails.
    expect(Object.keys(validate({ data: { title: "Dune" } }))).toEqual(["categoryId"]);
    expect(validate({ data: { title: "Dune", categoryId: 2 } })).toEqual({});
    // A value the form holds is still validated.
    expect(
      Object.keys(validate({ data: { title: "Dune", authorId: "x", categoryId: 2 } })),
    ).toEqual(["authorId"]);
    // The per-field validator (live errors) agrees.
    expect(createFieldValidator(def.flatMap.get("authorId")!)(undefined)).toBe(true);
    expect(createFieldValidator(def.flatMap.get("categoryId")!)(undefined)).not.toBe(true);
  });

  it("a /meta `readOnly` field is never validated", () => {
    const def = createFormDef(DerivedRow, { metaFields: { name: { readOnly: true } } });
    const { name: _, ...rest } = created;
    expect(getFormValidator(def)({ data: rest })).toEqual({});
  });
});

describe("a required field left empty fails with code REQUIRED (since 0.1.209)", () => {
  // WHY: only a picker did — a number, a date, a selection, a decimal … reported its type error
  // ("Expected number, got undefined"), which a translator keyed on `REQUIRED` never worded.
  it("every input kind, left undefined or holding a null its type refuses; live errors agree", () => {
    const def = createFormDef(RequiredMarker);
    const validate = getFormValidator(def, { errorLimit: 100 });
    const t = ((id: string) => (id === "REQUIRED" ? "Pflichtfeld" : id)) as UiT;
    const nulls = Object.fromEntries(def.fields.map((f) => [f.path, null]));
    const kinds = ["title", "email", "pages", "price", "seq", "due", "at", "status", "active"];
    const structures = ["tags", "tag", "pair", "either"];
    for (const data of [{}, nulls]) {
      const errors = validate({ data, t });
      for (const path of [...kinds, ...structures]) {
        expect([path, errors[path]]).toEqual([path, "Pflichtfeld"]);
      }
    }
    // `@meta.required note: string | null` takes null
    expect(validate({ data: nulls, t }).remark).toBeUndefined();
    for (const path of kinds) {
      const prop = def.fields.find((f) => f.path === path)!.prop;
      expect([path, createFieldValidator(prop, { t })(undefined)]).toEqual([path, "Pflichtfeld"]);
    }
  });
});

describe("a required value-help picker left unpicked (since 0.1.198)", () => {
  // The form's missing value, not a wrong type: code `REQUIRED`, as `@meta.required`
  // reports it — which a number field may not carry.
  const def = createFormDef(RequiredPickForm);
  const validate = getFormValidator(def);
  const unpicked = { title: "Dune", pages: 1 };
  const filled = { ...unpicked, authorId: 2, reviewerId: 3, errorCode: "E1" };
  const required = {
    authorId: "Must not be empty",
    reviewerId: "Pick a reviewer",
    errorCode: "Must not be empty",
  };

  it("fails with 'Must not be empty', or its @expect.message", () => {
    expect(validate({ data: unpicked })).toEqual(required);
  });

  it("fails the same when the picker's × emptied it: null for a number key, '' for a string key", () => {
    const cleared = { ...filled, authorId: null, reviewerId: null, errorCode: "" };
    expect(validate({ data: cleared })).toEqual(required);
    // A plain string input may hold "".
    expect(validate({ data: { ...filled, title: "" } })).toEqual({});
  });

  it("is reported with code REQUIRED, so it translates by the code", () => {
    const t = ((id: string) => (id === "REQUIRED" ? "Bitte auswählen" : id)) as UiT;
    expect(validate({ data: unpicked, t })).toEqual({
      authorId: "Bitte auswählen",
      reviewerId: "Pick a reviewer",
      errorCode: "Bitte auswählen",
    });
  });

  it("a field's own rule — a plugin before it — words its error first", () => {
    const withRule = getFormValidator(def, {
      plugins: [
        (ctx) => {
          if (ctx.path !== "authorId") return undefined;
          ctx.error("Pick an author");
          return false;
        },
      ],
    });
    expect(withRule({ data: unpicked })).toEqual({
      ...required,
      authorId: "Pick an author",
    });
  });

  // WHY: one rule since 0.1.209 — any required value left empty is missing, not a wrong type
  // ("Expected number, got undefined"): code `REQUIRED`, as a picker's.
  it("a plain required number left empty fails the same, with code REQUIRED", () => {
    const { pages: _p, ...noPages } = filled;
    expect(validate({ data: noPages })).toEqual({ pages: "Must not be empty" });
    expect(validate({ data: { ...filled, pages: null } })).toEqual({ pages: "Must not be empty" });
  });

  it("the per-field validator (live errors) agrees, given the field's `picker`", () => {
    const field = (name: string) => {
      const f = def.fields.find((x) => x.path === name)!;
      return createFieldValidator(f.prop, { picker: f.picker });
    };
    expect(field("authorId")(undefined)).toBe("Must not be empty");
    expect(field("authorId")(null)).toBe("Must not be empty");
    expect(field("reviewerId")(undefined)).toBe("Pick a reviewer");
    expect(field("errorCode")("")).toBe("Must not be empty");
    expect(field("pages")(undefined)).toBe("Must not be empty");
    // Without it an unpicked `""` key passes as text; a missing value is missing all the same.
    expect(createFieldValidator(def.flatMap.get("errorCode")!)("")).toBe(true);
    expect(createFieldValidator(def.flatMap.get("authorId")!)(undefined)).toBe("Must not be empty");
  });

  it("only for the fields the form renders as a picker: others pass on their text seed as before", () => {
    const scope = createFormDef(PickerScopeForm);
    expect(scope.fields.filter((f) => f.picker).map((f) => f.path)).toEqual(["reviewCode"]);
    const seed = createFormData(PickerScopeForm).value;
    // A union-typed reference, a tuple position, an FK typed `text`; an array item added.
    expect(seed).toStrictEqual({ unionChain: "", pair: ["", ""], codes: [] });
    const validateScope = getFormValidator(scope);
    const filled = { ...seed, authorId: 1 };
    expect(validateScope({ data: { ...filled, codes: [""], reviewCode: "E1" } })).toEqual({});
    // A `@ui.valueHelp` binding on a plain string column takes "" (not a foreign key) ...
    expect(validateScope({ data: { ...filled, reviewCode: "" } })).toEqual({});
    // ... and fails when unpicked.
    expect(validateScope({ data: { ...filled } })).toEqual({ reviewCode: "Must not be empty" });
  });

  it("a custom picker component (@ui.form.component) is a picker: unset in a new form, required; a custom type name is not", () => {
    const form = createFormDef(ComponentPickerForm);
    expect(form.fields.filter((f) => f.picker).map((f) => f.path)).toEqual([
      "authorId",
      "editorId",
    ]);
    // A custom type name alone (`reviewerId`) is a plain field: a number, unset too.
    const seed = createFormData(ComponentPickerForm).value;
    expect(seed).toStrictEqual({ title: "" });
    const validateForm = getFormValidator(form);
    const required = { authorId: "Must not be empty", editorId: "Must not be empty" };
    const filled = { ...seed, reviewerId: 1 };
    expect(validateForm({ data: filled })).toEqual(required);
    expect(validateForm({ data: { ...filled, authorId: null, editorId: null } })).toEqual(required);
  });

  it("marks nested object fields and object rows of an array as pickers", () => {
    const book = createFormDef(NewBookForm);
    expect(book.fields.filter((f) => f.picker).map((f) => f.path)).toEqual([
      "authorId",
      "errorCode",
      "reviewCode",
      "categoryId",
      "shipping.authorId",
    ]);
    const lines = book.fields.find((f) => f.path === "lines") as FormArrayFieldDef;
    expect(lines.itemField.picker).toBeUndefined();
    const row = (lines.itemField as FormObjectFieldDef).objectDef.fields;
    expect(row.filter((f) => f.picker).map((f) => f.path)).toEqual(["authorId"]);
  });
});

describe("an FK picker whose @meta.default is '' (since 0.1.199)", () => {
  // `''` is the field's own "none": an @InputForm input that may stay empty.
  const def = createFormDef(EmptyDefaultPickForm);
  const validate = getFormValidator(def);
  const field = (name: string) => {
    const f = def.fields.find((x) => x.path === name)!;
    return createFieldValidator(f.prop, { picker: f.picker });
  };

  it("takes '': a new form seeded from the default submits", () => {
    const seed = createFormData(EmptyDefaultPickForm).value;
    expect(seed).toStrictEqual({ copyFrom: "", fallback: "E1" });
    expect(validate({ data: { ...seed } })).toEqual({});
    expect(field("copyFrom")("")).toBe(true);
  });

  it("still fails absent or null; a default other than '' keeps '' missing", () => {
    expect(validate({ data: { fallback: "E1" } })).toEqual({ copyFrom: "Must not be empty" });
    expect(validate({ data: { copyFrom: null, fallback: "E1" } })).toEqual({
      copyFrom: "Must not be empty",
    });
    expect(validate({ data: { copyFrom: "", fallback: "" } })).toEqual({
      fallback: "Must not be empty",
    });
    expect(field("copyFrom")(undefined)).toBe("Must not be empty");
    expect(field("copyFrom")(null)).toBe("Must not be empty");
    expect(field("fallback")("")).toBe("Must not be empty");
  });
});

/** A failing root rule that, like ui-fns, still walks the children. */
const rootRule: TValidatorPlugin = (ctx, prop, value) => {
  if (ctx.path !== "") return undefined;
  ctx.error("form says no");
  ctx.validateAnnotatedType(prop, value);
  return false;
};

/** Two errors at the root path, like a container rule plus a shape check. */
const twice: TValidatorPlugin = (ctx) => {
  if (ctx.path !== "") return undefined;
  ctx.error("rule message");
  ctx.error("shape message");
  return false;
};

describe("getFormValidator — form-level errors", () => {
  it("keys a root-level error `__form`, beside the field errors", () => {
    const def = createFormDef(DerivedRow);
    const { name: _, ...rest } = created;
    const errors = getFormValidator(def, { plugins: [rootRule] })({ data: rest });
    expect(errors).toEqual({ __form: "form says no", name: expect.any(String) });
  });

  it("keeps the first error reported at a path", () => {
    const def = createFormDef(DerivedRow);
    expect(getFormValidator(def, { plugins: [twice] })({ data: created })).toEqual({
      __form: "rule message",
    });
  });
});

describe("@db.onUpdate.now fields", () => {
  // Every update stamp left out; the tuple and the union hold one too.
  const row = {
    name: "Ada",
    trace: {},
    audit: {},
    lines: [{ qty: "1" }],
    pair: [1, "a"],
    either: { note: "n" },
  };

  it("a create form may leave out a stamp with a default, not a bare one", () => {
    const validate = getFormValidator(createFormDef(StampedRow));
    expect(Object.keys(validate({ data: row }))).toEqual(["editedAt"]);
    expect(validate({ data: { ...row, editedAt: 1 } })).toEqual({});
    // A value the user enters is still checked.
    expect(Object.keys(validate({ data: { ...row, editedAt: 1, updatedAt: "x" } }))).toEqual([
      "updatedAt",
    ]);
  });

  it("an edit form never validates a stamp the server sets", () => {
    const validate = getFormValidator(createFormDef(StampedRow, { mode: "edit" }));
    expect(validate({ data: row })).toEqual({});
    const bad = {
      ...row,
      updatedAt: "x",
      editedAt: "x",
      trace: { updatedAt: "x" },
      audit: { updatedAt: "x" },
      lines: [{ qty: "1", updatedAt: "x" }],
      touchedAt: "x",
    };
    expect(validate({ data: bad })).toEqual({});
    // Ordinary fields, and a stamp below a tuple (stored as sent), still are.
    const { name: _, ...noName } = bad;
    expect(Object.keys(validate({ data: { ...noName, pair: ["x", "a"] } }))).toEqual([
      "name",
      "pair.0",
    ]);
  });

  it("an edit form validates a stamp the server does not set", () => {
    const validate = getFormValidator(createFormDef(StampedRow, { mode: "edit" }));
    // An array element and a field reference: stored as sent.
    expect(Object.keys(validate({ data: { ...row, stamps: ["x"], refTouched: "x" } }))).toEqual([
      "stamps.0",
      "refTouched",
    ]);
    // `StampedVariant.updatedAt` is set in `stampedAudit` but not below
    // `either`, which shares the prop — so it is still checked.
    expect(Object.keys(validate({ data: { ...row, stampedAudit: { updatedAt: "x" } } }))).toEqual([
      "stampedAudit.updatedAt",
    ]);
  });
});

describe("@db.writeOnly fields", () => {
  const secret = (meta: Record<string, unknown> = {}) => {
    const t = defineAnnotatedType()
      .designType("string")
      .annotate("db.writeOnly" as never, true as never);
    for (const [k, v] of Object.entries(meta)) t.annotate(k as never, v as never);
    return t.$type;
  };
  const type = defineAnnotatedType("object")
    .prop("password", secret({ "meta.required": {}, "expect.minLength": { length: 8 } }))
    .prop("access", defineAnnotatedType("object").prop("key", secret()).$type)
    .prop(
      "tokens",
      defineAnnotatedType("array").of(defineAnnotatedType("object").prop("hash", secret()).$type)
        .$type,
    ).$type;

  // WHY: reads never return the value, so requiring it would block every edit of the row.
  it("an edit form lets a required one be absent, but judges an entered value", () => {
    const validate = getFormValidator(createFormDef(type, { mode: "edit" }));
    expect(validate({ data: { access: {}, tokens: [] } })).toEqual({});
    expect(Object.keys(validate({ data: { password: "abc", access: {}, tokens: [] } }))).toEqual([
      "password",
    ]);
  });

  // WHY: nothing is stored yet for a new record, nor for a row the form added to an array.
  it("a create form and an array row require it", () => {
    const create = getFormValidator(createFormDef(type));
    expect(Object.keys(create({ data: { access: {}, tokens: [] } }))).toEqual([
      "password",
      "access.key",
    ]);
    const edit = getFormValidator(createFormDef(type, { mode: "edit" }));
    expect(Object.keys(edit({ data: { access: {}, tokens: [{}] } }))).toEqual(["tokens.0.hash"]);
  });

  // WHY: the server keeps every write-only path a patch leaves out — a read omits the whole object.
  it("an object holding a secret, and the fields inside a secret object, may be absent", () => {
    const nested = defineAnnotatedType("object")
      .prop("auth", defineAnnotatedType("object").prop("token", secret()).$type)
      .prop(
        "cred",
        defineAnnotatedType("object")
          .prop("user", defineAnnotatedType().designType("string").$type)
          .prop("pass", defineAnnotatedType().designType("string").$type)
          .annotate("db.writeOnly" as never, true as never).$type,
      ).$type;
    const def = createFormDef(nested, { mode: "edit" });
    expect([...keptPaths(def)].toSorted()).toEqual([
      "auth",
      "auth.token",
      "cred",
      "cred.pass",
      "cred.user",
    ]);
    const validate = getFormValidator(def);
    expect(validate({ data: {} })).toEqual({});
    expect(validate({ data: { cred: { pass: "x" } } })).toEqual({});
    expect(keptPaths(createFormDef(nested)).size).toBe(0);
  });

  it("a field validator lets an absent value pass where the form keeps the stored one", () => {
    expect(createFieldValidator(secret(), { kept: true })(undefined)).toBe(true);
    expect(createFieldValidator(secret())(undefined)).not.toBe(true);
  });

  // WHY: an app's own rule may ask for the secret in some cases.
  it("the app's own rules still run on an absent one", () => {
    const refuse: TValidatorPlugin = (ctx, _def, value) => {
      if (ctx.path !== "password" || value !== undefined) return undefined;
      ctx.error("Enter it again");
      return false;
    };
    const validate = getFormValidator(createFormDef(type, { mode: "edit" }), {
      plugins: [refuse],
    });
    expect(validate({ data: { access: {}, tokens: [] } })).toEqual({ password: "Enter it again" });
  });
});

describe("@db.onUpdate.inc fields", () => {
  it("a create form may leave a change counter out — the server starts it at 0", () => {
    const validate = getFormValidator(createFormDef(CountedRow));
    expect(validate({ data: { name: "Ada" } })).toEqual({});
  });

  it("an edit form never validates it — the server sets it on every update", () => {
    const validate = getFormValidator(createFormDef(CountedRow, { mode: "edit" }));
    expect(validate({ data: { name: "Ada", revision: "x" } })).toEqual({});
  });
});

// ── rootOnly container validation (perf: descendants are not walked) ──

describe("emptied optional fields (business mode, since 0.1.205)", () => {
  const def = createFormDef(OptionalScalars);
  const validator = getFormValidator(def);
  const fieldOf = (path: string) => def.fields.find((f) => f.path === path)!;
  const base = { title: "t", pages: 1, reqAuthor: 1, reqCode: "E1" };

  // WHY: every value an emptied business input writes passes the form validator — no validator change.
  it('accepts null on optional fields, "" on plain optional text, null on an optional e-mail', () => {
    const data = {
      ...base,
      note: "",
      memo: "",
      email: null,
      code: null,
      nick: null,
      qty: null,
      price: null,
      due: null,
      status: null,
      authorId: null,
      errorCode: null,
      active: false,
    };
    expect(validator({ data })).toEqual({});
    expect(createFieldValidator(fieldOf("note").prop)("")).toBe(true);
    expect(createFieldValidator(fieldOf("email").prop)(null)).toBe(true);
    expect(createFieldValidator(fieldOf("qty").prop)(null)).toBe(true);
  });

  // WHY: an optional @meta.required field can't be cleared once set — the form says so, as the server does.
  it('rejects "" and null on an optional @meta.required field with REQUIRED', () => {
    const t = ((id: string) => (id === "REQUIRED" ? "required!" : id)) as UiT;
    for (const country of ["", null]) {
      expect(validator({ data: { ...base, country }, t })).toEqual({ country: "required!" });
    }
    expect(createFieldValidator(fieldOf("country").prop)("")).not.toBe(true);
    expect(createFieldValidator(fieldOf("country").prop)(null)).not.toBe(true);
    // left out (a create form) it passes
    expect(validator({ data: base })).toEqual({});
  });
});

describe("createFieldValidator rootOnly", () => {
  const str = (meta: Record<string, unknown> = {}) => {
    const t = defineAnnotatedType().designType("string").$type;
    for (const [k, v] of Object.entries(meta)) t.metadata.set(k as never, v as never);
    return t;
  };
  const obj = (props: Record<string, TAtscriptAnnotatedType>) => {
    const h = defineAnnotatedType("object");
    for (const [k, v] of Object.entries(props)) h.prop(k, v);
    return h.$type;
  };
  const arr = (of: TAtscriptAnnotatedType, meta: Record<string, unknown> = {}) => {
    const t = defineAnnotatedType("array").of(of).$type;
    for (const [k, v] of Object.entries(meta)) t.metadata.set(k as never, v as never);
    return t;
  };
  const union = (...items: TAtscriptAnnotatedType[]) => {
    const h = defineAnnotatedType("union");
    for (const i of items) h.item(i);
    return h.$type;
  };
  const nullType = () => defineAnnotatedType().designType("null").$type;
  const tuple = (...items: TAtscriptAnnotatedType[]) => {
    const h = defineAnnotatedType("tuple");
    for (const i of items) h.item(i);
    return h.$type;
  };

  /** The pre-optimization algorithm: full walk, then pick the root-path error. */
  function fullWalkRootOnly(prop: TAtscriptAnnotatedType) {
    const v = new Validator(prop, { plugins: [...getDefaultValidatorPlugins()] });
    return (value: unknown) => {
      if (v.validate(value, true)) return true;
      return v.errors.find((e) => e.path === "")?.message ?? true;
    };
  }

  const required = str({ "expect.minLength": { length: 1 } });
  const item = obj({ a: required, b: required });
  const cases: Array<[string, TAtscriptAnnotatedType, unknown[]]> = [
    [
      "object",
      obj({ x: required, nested: item, list: arr(item) }),
      [
        { x: "ok", nested: { a: "1", b: "2" }, list: [{ a: "1", b: "2" }] },
        { x: "", nested: { a: "", b: "" }, list: [{ a: "", b: 1 }] },
        "not an object",
        [],
      ],
    ],
    [
      "array with length bounds",
      arr(item, { "expect.minLength": { length: 2 }, "expect.maxLength": { length: 3 } }),
      [
        [{ a: "1", b: "2" }],
        [
          { a: "", b: "" },
          { a: "", b: "" },
        ],
        [
          { a: "1", b: "2" },
          { a: "1", b: "2" },
          { a: "1", b: "2" },
          { a: "1", b: "2" },
        ],
        "nope",
      ],
    ],
    [
      "array with unique items",
      arr(str(), { "expect.array.uniqueItems": true }),
      [
        ["a", "b"],
        ["a", "a"],
      ],
    ],
    ["tuple", tuple(required, item), [["x", { a: "1", b: "2" }], ["", { a: "", b: "" }], ["x"]]],
    [
      "union of objects (full walk kept)",
      union(obj({ kind: str(), a: required }), obj({ b: required })),
      [{ kind: "k", a: "1" }, { b: "" }, { a: "" }, 42],
    ],
    [
      "object holding a union",
      obj({ u: union(required, arr(str())) }),
      [{ u: "" }, { u: 5 }, { u: ["x"] }],
    ],
  ];

  for (const [name, prop, values] of cases) {
    it(`${name}: same root verdict as the full walk`, () => {
      const fast = createFieldValidator(prop, { rootOnly: true });
      const ref = fullWalkRootOnly(prop);
      for (const value of values) expect(fast(value)).toEqual(ref(value));
    });
  }

  // WHY: a required container left empty is missing, as the form validator reports it at the
  // same path (since 0.1.209) — the live error said "Expected object".
  it("an empty required container root fails with code REQUIRED", () => {
    for (const prop of [obj({ a: required }), arr(str()), tuple(required)]) {
      const fast = createFieldValidator(prop, { rootOnly: true });
      expect([fast(null), fast(undefined)]).toEqual(["Must not be empty", "Must not be empty"]);
    }
    const nullable = createFieldValidator(union(obj({ a: required }), nullType()), {
      rootOnly: true,
    });
    expect(nullable(null)).toBe(true);
  });

  it("a container-level custom validator still runs at the root", () => {
    const prop = obj({ a: required });
    const rootRule: TValidatorPlugin = (ctx, def, value) =>
      def === prop && (value as { a?: string }).a === "bad"
        ? (ctx.error("root says no"), false)
        : undefined;
    const prev = getDefaultValidatorPlugins();
    setDefaultValidatorPlugins([rootRule]);
    try {
      const fast = createFieldValidator(prop, { rootOnly: true });
      expect(fast({ a: "bad" })).toBe("root says no");
      expect(fast({ a: "" })).toBe(true); // child error, not a root one
    } finally {
      setDefaultValidatorPlugins(prev);
    }
  });

  it("does not visit descendants of an object / array root", () => {
    const visited: string[] = [];
    const spy: TValidatorPlugin = (ctx) => {
      visited.push(ctx.path);
      return undefined;
    };
    const prev = getDefaultValidatorPlugins();
    setDefaultValidatorPlugins([spy]);
    try {
      createFieldValidator(arr(item), { rootOnly: true })([
        { a: "", b: "" },
        { a: "1", b: "2" },
      ]);
      expect(visited).toEqual([""]);
      visited.length = 0;
      // Without rootOnly the full walk still happens.
      createFieldValidator(arr(item))([{ a: "1", b: "2" }]);
      expect(visited).toEqual(["", "0", "0.a", "0.b"]);
    } finally {
      setDefaultValidatorPlugins(prev);
    }
  });
});
