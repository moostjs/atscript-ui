import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build } from "@atscript/core";
import { tsPlugin } from "@atscript/typescript";
import uiPlugin from "@atscript/ui/plugin";
import { describe, expect, it } from "vite-plus/test";

import wfPlugin from "../plugin";

/** Compile one `.as` document and return its diagnostics as `E: …` / `W: …`. */
async function diagnostics(text: string): Promise<string[]> {
  const rootDir = mkdtempSync(join(tmpdir(), "moost-wf-plugin-"));
  writeFileSync(join(rootDir, "t.as"), text);
  const repo = await build({
    rootDir,
    entries: ["t.as"],
    plugins: [tsPlugin(), uiPlugin(), wfPlugin()],
  });
  return repo
    .getDoc(`file://${join(rootDir, "t.as")}`)!
    .getDiagMessages()
    .map((m) => `${Number(m.severity) === 1 ? "E" : "W"}: ${m.message}`);
}

describe("@wf.action.withData diagnostics", () => {
  it("accepts a field with one action annotation", async () => {
    expect(
      await diagnostics(`
export interface Form {
    code: string
    @ui.form.action 'resend'
    resend: ui.action
    @wf.action.withData 'saveDraft'
    saveDraft: ui.action
}`),
    ).toEqual([]);
  });

  // `@ui.form.action` gives the withData action its link label (a password
  // field's "Forgot password?" that sends the typed login with it).
  it("accepts @ui.form.action naming the same action on the field, in either order", async () => {
    expect(
      await diagnostics(`
export interface Form {
    @ui.form.action 'forgotPassword', 'Forgot password?'
    @wf.action.withData 'forgotPassword'
    password: string
    @wf.action.withData 'saveDraft'
    @ui.form.action 'saveDraft', 'Save draft'
    saveDraft?: ui.action
}`),
    ).toEqual([]);
  });

  // The link would fire an action withData never declared.
  it("is an error next to @ui.form.action naming a different action on the field", async () => {
    const messages = await diagnostics(`
export interface Form {
    code: string
    @ui.form.action 'resend'
    @wf.action.withData 'saveDraft'
    saveDraft: ui.action
    @wf.action.withData 'forgotPassword'
    @ui.form.action 'reset'
    password: string
}`);
    expect(messages).toEqual([
      "E: @ui.form.action 'resend' and @wf.action.withData 'saveDraft' name different actions — " +
        "a field's action link and its withData must name the same action",
      "E: @ui.form.action 'reset' and @wf.action.withData 'forgotPassword' name different actions — " +
        "a field's action link and its withData must name the same action",
    ]);
  });

  it("is an error next to @ui.form.action naming a different action on the same type", async () => {
    const messages = await diagnostics(`
@ui.form.action 'resend'
@wf.action.withData 'saveDraft'
export type SaveDraft = ui.action
`);
    expect(messages).toHaveLength(1);
    expect(messages[0]).toMatch(
      /^E: @ui\.form\.action 'resend' and @wf\.action\.withData 'saveDraft'/,
    );
  });
});

describe("@wf.store.fromContext diagnostics", () => {
  const field = (type: string) =>
    diagnostics(`
export type Choice = 'a' | 'b'
export interface Row {
    text?: string
    @wf.store.fromContext 'x'
    x?: ${type}
}`);

  // `fixtures/shadow-types.as` has the same types; the store copies into each.
  it.each([
    "string",
    "string.email",
    "Row.text",
    "number",
    "number.timestamp",
    "boolean",
    "'a'",
    "(string)",
    "('a')",
    "5",
  ])("takes %s, which the store copies", async (type) => {
    expect(await field(type)).toEqual([]);
  });

  // WHY: only a named type was looked at, and the store left these columns empty without a word.
  it.each([
    "string[]",
    "{ y: string }",
    "({ y: string })",
    "[string, number]",
    "'a' | 'b'",
    "string | null",
    "Choice",
  ])("refuses %s, which the store skips", async (type) => {
    expect(await field(type)).toEqual([
      "E: @wf.store.fromContext: field must be a primitive — got non-primitive type",
    ]);
  });

  it.each(["decimal", "long"])("refuses %s by its name", async (type) => {
    expect(await field(type)).toEqual([
      `E: @wf.store.fromContext is not compatible with type "${type}" — only string | number | ` +
        "boolean are supported (no arrays, objects, or decimal)",
    ]);
  });
});
