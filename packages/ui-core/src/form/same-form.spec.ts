import { isAnnotationSpec, type TAnnotationsTree } from "@atscript/core";
import {
  deserializeAnnotatedType,
  serializeAnnotatedType,
  type TAtscriptAnnotatedType,
} from "@atscript/typescript/utils";
import { createFormDef, type FormDef } from "@atscript/ui";
import uiPlugin from "@atscript/ui/plugin";
import { describe, expect, it } from "vitest";
import { TripForm } from "../__tests__/fixtures/trip-form.as";
import { TreeForm, LoginForm } from "../__tests__/fixtures/same-form.as";
import { isSameField, isSameForm, UI_TEXTS } from "./same-form";

/** The def of the type read again, changed in between. */
function again(type: TAtscriptAnnotatedType, change?: (json: any) => void): FormDef {
  const json = structuredClone(serializeAnnotatedType(type));
  change?.(json);
  return createFormDef(deserializeAnnotatedType(json));
}

const label = (path: string, text: string) => (json: any) => {
  json.type.props[path].metadata["meta.label"] = text;
};

describe("isSameForm", () => {
  const def = createFormDef(LoginForm);

  it("a form read again, whatever its texts and what its inputs show", () => {
    expect(isSameForm(def, again(LoginForm))).toBe(true);
    expect(isSameForm(def, again(LoginForm, label("name", "Name (de)")))).toBe(true);
    expect(isSameForm(def, createFormDef(LoginForm, { mode: "edit" }))).toBe(true);
    const capped = again(LoginForm, (json) => {
      json.type.props.name.metadata["expect.maxLength"] = { length: 5 };
    });
    expect(isSameForm(def, capped)).toBe(true);
  });

  it("not another one: by its name, its fields, or what an object of it is", () => {
    expect(isSameForm(def, createFormDef(TripForm))).toBe(false);
    const changes: ((json: any) => void)[] = [
      (json) => (json.id = "SignupForm"),
      (json) => delete json.type.props.name,
      (json) => (json.type.props.name.metadata["ui.form.hidden"] = true),
      (json) => (json.type.props.address.metadata["meta.readonly"] = true),
      (json) => delete json.type.props.address.type.props.street,
      (json) => (json.metadata["db.table"] = "logins"),
    ];
    for (const change of changes) expect(isSameForm(def, again(LoginForm, change))).toBe(false);
    const type = deserializeAnnotatedType(serializeAnnotatedType(LoginForm));
    expect(isSameForm(def, createFormDef(type, { mode: "edit" }))).toBe(false);
  });

  it("without a name only when no input differs either", () => {
    const unnamed = (change?: (json: any) => void) =>
      again(LoginForm, (json) => {
        delete json.id;
        change?.(json);
      });
    expect(isSameForm(unnamed(), unnamed(label("name", "Name (de)")))).toBe(true);
    expect(isSameForm(unnamed(), def)).toBe(false);
    const capped = unnamed((json) => {
      json.type.props.name.metadata["expect.maxLength"] = { length: 5 };
    });
    expect(isSameForm(unnamed(), capped)).toBe(false);
  });

  // WHY: an array the server locked kept its "Add" button.
  it("with other options for the same type only when no field that holds others is locked", () => {
    const withReadOnly = (path: string) =>
      createFormDef(LoginForm, { metaFields: { [path]: { readOnly: true } } });
    expect(isSameForm(def, createFormDef(LoginForm, { mode: "edit" }))).toBe(true);
    expect(isSameForm(def, withReadOnly("name"))).toBe(true);
    expect(isSameForm(def, withReadOnly("address"))).toBe(false);
    expect(isSameForm(withReadOnly("contact"), withReadOnly("contact"))).toBe(true);
  });

  it("comes to an end with a type inside itself", () => {
    expect(isSameForm(createFormDef(TreeForm), createFormDef(TreeForm))).toBe(true);
    expect(isSameForm(createFormDef(TreeForm), again(TreeForm))).toBe(true);
  });
});

describe("isSameField", () => {
  const field = (path: string, change?: (json: any) => void) =>
    again(LoginForm, change).fields.find((candidate) => candidate.path === path)!;

  it("leaves out the texts, and the labels of the options and variants", () => {
    const relabel = (json: any) => {
      const { role, contact } = json.type.props;
      role.metadata["ui.literalLabel"][0].label = "Chef";
      role.metadata["ui.literalLabel"][0].description = "Darf alles.";
      role.metadata["ui.form.hint"] = "Hinweis";
      contact.type.items[1].metadata["meta.label"] = "Anruf";
    };
    expect(isSameField(field("role"), field("role", relabel))).toBe(true);
    expect(isSameField(field("contact"), field("contact", relabel))).toBe(true);
  });

  it("counts everything else, a variant's too", () => {
    const change = (json: any) => {
      const { role, contact } = json.type.props;
      role.metadata["my.icon"] = "crown";
      contact.type.items[1].metadata["meta.readonly"] = true;
    };
    expect(isSameField(field("role"), field("role", change))).toBe(false);
    expect(isSameField(field("contact"), field("contact", change))).toBe(false);
    const picker = { ...field("name"), valueHelpInfo: { url: "/a", targetField: "id" } };
    expect(
      isSameField(picker, { ...picker, valueHelpInfo: { url: "/a", targetField: "id" } }),
    ).toBe(true);
    expect(
      isSameField(picker, { ...picker, valueHelpInfo: { url: "/b", targetField: "id" } }),
    ).toBe(false);
  });
});

// WHY: a text key missing here makes its field a new one with each language.
it("the texts are those the annotations declare", async () => {
  const found: [string, unknown][] = [];
  const walk = (tree: TAnnotationsTree, path: string) => {
    for (const [key, node] of Object.entries(tree)) {
      const at = key === "$self" ? path : path ? `${path}.${key}` : key;
      if (!isAnnotationSpec(node)) {
        walk(node as TAnnotationsTree, at);
        continue;
      }
      const texts = node.arguments.filter((argument) => argument.userText === true);
      if (texts.length === 0) continue;
      const single = !Array.isArray(node.config.argument);
      found.push([at, single ? true : texts.map(({ name }) => name)]);
    }
  };
  walk((await uiPlugin().config!({} as never))!.annotations!, "");
  expect(Object.fromEntries(found)).toEqual(Object.fromEntries(UI_TEXTS));
});
