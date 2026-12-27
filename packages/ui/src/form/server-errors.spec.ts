import type { TAtscriptAnnotatedType } from "@atscript/typescript/utils";
import { serializeMetaType } from "@atscript/db/meta";
import { describe, expect, it } from "vitest";
import { AmtPayment } from "../__tests__/fixtures/amounts.as";
import { UkTask } from "../__tests__/fixtures/unique-keys.as";
import { deserializeServedType } from "../i18n/model-texts";
import { createUiTexts } from "../i18n/ui-texts";
import { validatorErrorsToMap } from "./error-utils";
import { serverErrors } from "./server-errors";

const type = UkTask as unknown as TAtscriptAnnotatedType;
/** The entries Atscript DB answers with: one for each field of the key, all with the same message. */
const taken = (
  fields: string[],
  message = fields.length === 1
    ? "Value must be unique"
    : `The combination of "${fields.join('", "')}" must be unique`,
) => fields.map((path) => ({ path, message, code: "UNIQUE", params: { index: "key", fields } }));
const missing = (fields: string[], message: string, more = {}) =>
  fields.map((path) => ({
    path,
    message,
    code: "FK_MISSING",
    params: { fields, target: "projects", ...more },
  }));
const german = (dict: Record<string, string>) =>
  createUiTexts({ locale: () => "de", translate: () => (id, params) => fill(dict[id], params) });
const fill = (text: string | undefined, params: Record<string, unknown> = {}) =>
  text?.replace("{fields}", String(params.fields));

// WHY: `The combination of "title", "projectId" must be unique` shows the user names of the code.
describe("a unique key of several fields", () => {
  it("is said with the labels of the form", () => {
    const said = "A record with this Title and Project already exists";
    const errors = serverErrors(taken(["title", "projectId"]), { type, data: {} });
    expect(validatorErrorsToMap(errors)).toEqual({ title: said, projectId: said });
    // No label: the name as the form writes it.
    const [first] = serverErrors(taken(["title", "projectId", "dueYear"]), { type, data: {} });
    expect(first!.message).toBe("A record with this Title, Project, and Due Year already exists");
  });

  it("leaves out a field the type does not have", () => {
    const of = { type, data: {} };
    expect(serverErrors(taken(["tenantId", "title"]), of)[1]!.message).toBe(
      "A record with this Title already exists",
    );
    const unknown = taken(["tenantId", "area"]);
    expect(serverErrors(unknown, of)).toEqual(unknown);
  });

  it("finds the fields of a list, with and without the number of the row", () => {
    for (const at of ["steps.0", "steps"]) {
      const errors = taken([`${at}.name`, `${at}.position`]);
      expect(serverErrors(errors, { type, data: {} })[0]!.message).toBe(
        "A record with this Step and Position already exists",
      );
    }
  });

  it("speaks the language of the app", () => {
    const { t, locale } = german({
      UI_FORM_RECORD_EXISTS: "Es gibt schon einen Eintrag mit: {fields}",
      Title: "Titel",
      Project: "Projekt",
    });
    const of = { type, data: {}, t, locale: locale() };
    const said = "Es gibt schon einen Eintrag mit: Titel und Projekt";
    const fields = ["title", "projectId"];
    expect(serverErrors(taken(fields), of)[0]!.message).toBe(said);
    // Also in place of the translation of the server, which knows no labels.
    const served = taken(fields, "title, projectId ist bereits vergeben");
    expect(serverErrors(served, of)[0]!.message).toBe(said);
  });

  it("takes the labels of a served type as they are", () => {
    const { t, locale } = german({ Title: "Titel" });
    const served = deserializeServedType({ ...serializeMetaType(type), $i18n: {} } as never);
    const of = { type: served, data: {}, t, locale: locale() };
    expect(serverErrors(taken(["title", "projectId"]), of)[0]!.message).toBe(
      "A record with this Title und Project already exists",
    );
  });

  it("a message the server has worded itself stays without a text of the app", () => {
    const errors = taken(["title", "projectId"], "title, projectId ist bereits vergeben");
    expect(serverErrors(errors, { type, data: {} })).toEqual(errors);
    const custom = taken(["title", "projectId"]).map((error) => ({ ...error, custom: true }));
    expect(serverErrors(custom, { type, data: {} })).toEqual(custom);
  });
});

it("one unique field, and errors without the names, stay as they are", () => {
  const errors = [
    ...taken(["email"]),
    { path: "", message: "Value must be unique", code: "UNIQUE", params: { index: "x" } },
    { path: "title", message: "Not today" },
  ];
  expect(serverErrors(errors, { type, data: {} })).toEqual(errors);
});

// WHY: `References a non-existent record in "projects"` names a table of the database.
describe("a reference to a record that is not there", () => {
  const one = 'References a non-existent record in "projects"';
  const several = '"title", "projectId" reference a non-existent record in "projects"';
  const of = { type, data: {} };

  it("is said with the label of its field, or of its fields, and without the table", () => {
    const messages = (errors: ReturnType<typeof missing>) =>
      serverErrors(errors, of).map(({ message }) => message);
    expect(messages(missing(["projectId"], one))).toEqual(["This Project does not exist"]);
    expect(messages(missing(["projectId"], `${one} (7)`))).toEqual(["This Project does not exist"]);
    expect(messages(missing(["projectId"], "References a non-existent record"))).toEqual([
      "This Project does not exist",
    ]);
    const both = "This combination of Title and Project does not exist";
    expect(messages(missing(["title", "projectId"], several))).toEqual([both, both]);
    // A field the type does not have is left out.
    expect(messages(missing(["tenantId", "projectId"], several))[1]).toBe(
      "This Project does not exist",
    );
  });

  it("speaks the language of the app; else the server's own words stay", () => {
    const { t, locale } = german({ UI_FORM_NOT_FOUND: "Nicht gefunden: {fields}" });
    const served = missing(["projectId"], "Verweist auf nichts");
    expect(serverErrors(served, { ...of, t, locale: locale() })[0]!.message).toBe(
      "Nicht gefunden: Project",
    );
    expect(serverErrors(served, of)).toEqual(served);
  });

  it("stays where the database cannot tell which reference it is", () => {
    const errors = missing(["projectId"], one, { ambiguous: true });
    expect(serverErrors(errors, of)).toEqual(errors);
  });
});

// WHY: "The result must be at least 100" for a limit of one euro.
describe("the limit of `$inc`, `$dec` and `$mul` on an amount", () => {
  const of = {
    type: AmtPayment as unknown as TAtscriptAnnotatedType,
    data: { fee: { $dec: 950 } },
    locale: "en-US",
  };
  const refused = (code: string, params: Record<string, number>, more = {}) => ({
    path: "fee",
    message: `The limit is ${Object.values(params).join()}`,
    code,
    params,
    ...more,
  });

  it.each([
    ["FIELD_OP_MIN", { min: 100 }, "The result must be at least €1.00"],
    ["FIELD_OP_MAX", { max: 500_000 }, "The result must be at most €5,000.00"],
    ["FIELD_OP_EXCLUSIVE_MIN", { min: 0 }, "The result must be greater than €0.00"],
    ["FIELD_OP_EXCLUSIVE_MAX", { max: 1950 }, "The result must be less than €19.50"],
  ])("%s says it in the currency", (code, params, said) => {
    expect(serverErrors([refused(code, params)], of)[0]!.message).toBe(said);
  });

  it("speaks the language of the app, with the amount in its place", () => {
    const { t } = createUiTexts({
      locale: () => "de",
      translate: () => (id, params) =>
        id === "FIELD_OP_MIN" ? `Mindestens ${String(params?.min)}` : undefined,
    });
    const [error] = serverErrors([refused("FIELD_OP_MIN", { min: 100 })], {
      ...of,
      t,
      locale: "de-DE",
    });
    expect(error!.message).toBe("Mindestens 1,00\u00A0€");
  });

  it("a message of the app's own and any other number stay as they are", () => {
    const errors = [
      refused("FIELD_OP_MIN", { min: 100 }, { custom: true }),
      refused("FIELD_OP_MIN", { min: 1 }, { path: "id" }),
    ];
    expect(serverErrors(errors, of)).toEqual(errors);
  });
});

it("the numbers of amounts are those the form shows, as with `amountErrors`", () => {
  const errors = [{ path: "fee", message: "low", code: "MIN", params: { min: 100, actual: 50 } }];
  const of = { type: AmtPayment as unknown as TAtscriptAnnotatedType, data: { fee: 50 } };
  expect(serverErrors(errors, { ...of, locale: "en-US" })[0]!.message).toBe(
    "Expected minimum €1.00, got €0.50",
  );
});

// WHY: a form said "Service Unavailable" in place of the app's own text for a save that failed.
it("when to ask again is no mistake of the user; what the server words itself stays", () => {
  const wait = { path: "", message: "Service Unavailable", params: { retryAfter: 5 } };
  const own = { ...wait, message: "Closed until 9", code: "STORE_THROTTLED" };
  const of = { type, data: {} };
  expect(serverErrors([wait], of)).toEqual([]);
  expect(serverErrors([own, { ...wait, path: "title" }], of)).toEqual([
    own,
    { ...wait, path: "title" },
  ]);
});
