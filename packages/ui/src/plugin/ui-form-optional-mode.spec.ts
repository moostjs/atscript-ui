import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build } from "@atscript/core";
import type { AtscriptDoc } from "@atscript/core";
import { tsPlugin } from "@atscript/typescript";
import { dbPlugin } from "@atscript/db/plugin";
import { serializeMetaType } from "@atscript/db/meta";
import { describe, expect, it } from "vitest";

import uiPlugin from "../plugin";
import { OptionalScalars } from "../__tests__/fixtures/optional-mode.as";
import { createFormDef } from "../form/create-form-def";
import { resolveOptionalMode } from "../form/optional-mode";
import { deserializeServedType } from "../i18n/model-texts";

async function compile(body: string): Promise<{ doc: AtscriptDoc; messages: string[] }> {
  const rootDir = mkdtempSync(join(tmpdir(), "ui-om-"));
  writeFileSync(join(rootDir, "t.as"), body);
  const repo = await build({
    rootDir,
    entries: ["t.as"],
    plugins: [tsPlugin(), dbPlugin(), uiPlugin()],
  });
  const doc = repo.getDoc(`file://${join(rootDir, "t.as")}`)!;
  const messages = doc
    .getDiagMessages()
    .map((m) => `${Number(m.severity) === 1 ? "E" : "W"}: ${m.message}`);
  return { doc, messages };
}

const errors = async (body: string) =>
  (await compile(body)).messages.filter((m) => m.startsWith("E"));

describe("@ui.form.optionalMode (since 0.1.205)", () => {
  // WHY: the editor contract — both words complete, any other word is refused.
  it("takes 'business' or 'technical' on an optional scalar field, nothing else", async () => {
    expect(
      await errors(`
export type Status = 'open' | 'closed'
export interface Ok {
    @ui.form.optionalMode 'technical'
    a?: string
    @ui.form.optionalMode 'business'
    b?: number
    @ui.form.optionalMode 'technical'
    c?: Status
    @ui.form.optionalMode 'technical'
    d?: boolean
}`),
    ).toEqual([]);
    expect(
      await errors(`
export interface Bad {
    @ui.form.optionalMode 'tri'
    a?: string
}`),
    ).toEqual([
      'E: @ui.form.optionalMode at argument #1 ("mode") must be one of [business, technical]',
    ]);
  });

  // WHY: on a required field the annotation would do nothing — say so instead of ignoring it.
  it("is an error on a required field", async () => {
    expect(
      await errors(`
export interface Req {
    @ui.form.optionalMode 'technical'
    a: string
}`),
    ).toEqual(["E: @ui.form.optionalMode applies to an optional field (name?: T)"]);
  });

  // WHY: optional structures always keep their Add / remove chrome — the annotation can't change that.
  it("is an error on an optional object, array, tuple or union (T | null included)", async () => {
    const m = await errors(`
export interface Structured {
    @ui.form.optionalMode 'business'
    a?: { x: string }
    @ui.form.optionalMode 'business'
    b?: string[]
    @ui.form.optionalMode 'business'
    c?: [string, number]
    @ui.form.optionalMode 'business'
    d?: string | number
    @ui.form.optionalMode 'business'
    e?: string | null
}`);
    expect(m).toHaveLength(5);
    expect(new Set(m)).toEqual(
      new Set([
        "E: @ui.form.optionalMode applies to a scalar field — optional objects, arrays, tuples and unions keep their Add / remove controls",
      ]),
    );
  });

  // WHY: annotate blocks run the same validate hook as inline annotations.
  it("is checked in an annotate block too", async () => {
    expect(
      await errors(`
export interface Host {
    a?: string
    b: string
}
annotate Host as HostForm {
    @ui.form.optionalMode 'technical'
    a
    @ui.form.optionalMode 'technical'
    b
}`),
    ).toEqual(["E: @ui.form.optionalMode applies to an optional field (name?: T)"]);
  });

  // WHY: hover text and a per-form scope are part of the shipped annotation.
  it("documents itself and its argument; stays with the declaring form", async () => {
    const { doc } = await compile("export interface X { a?: string }");
    const spec = doc.resolveAnnotation("ui.form.optionalMode")!;
    expect(spec.config.description).toContain("'technical'");
    expect(spec.config).toMatchObject({ nodeType: ["prop"], passedWhenReferred: false });
    expect(spec.arguments.map((a) => [a.name, a.values])).toEqual([
      ["mode", ["business", "technical"]],
    ]);
    expect(spec.arguments[0]!.description).toBeTruthy();
  });

  // WHY: `/meta` serves it, so a served form keeps a field's mode.
  it("survives the /meta round trip", () => {
    const served = createFormDef(deserializeServedType(serializeMetaType(OptionalScalars)));
    const fieldOf = (path: string) => served.fields.find((f) => f.path === path)!;
    expect(fieldOf("techNote").prop.metadata.get("ui.form.optionalMode")).toBe("technical");
    expect(resolveOptionalMode(fieldOf("techNote"), "business")).toBe("technical");
    expect(resolveOptionalMode(fieldOf("bizNote"), "technical")).toBe("business");
  });
});
