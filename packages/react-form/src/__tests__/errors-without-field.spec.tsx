import { useState } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import {
  AsField,
  AsForm,
  AsFormRoot,
  createAsFormDef,
  fieldOf,
  useAsForm,
  useAsFormDef,
  useAsFormState,
  type AsFormHandle,
} from "../index";
import { FormLevelForm } from "./fixtures/errors-without-field.as";
import { types } from "./form-helpers";
import { button, click, input, render, settle } from "./helpers";

const RECORD = () => ({
  title: "A",
  secret: "",
  box: { city: "Berlin" },
  contact: { email: "a@b.c" },
  rows: [{ name: "x" }, { name: "y" }],
});

const texts = (root: Element, selector: string) =>
  [...root.querySelectorAll<HTMLElement>(selector)]
    .filter((element) => !element.closest("[hidden], [style*='display: none']"))
    .map((element) => element.textContent!.trim())
    .filter(Boolean);

/** Every message on the page: in the banner, and at fields. */
const shown = (root: Element) => ({
  form: root.querySelector(".as-form-error-message")?.firstChild?.textContent,
  banner: texts(root, ".as-form-error-list li").toSorted(),
  fields: texts(root, ".as-error-slot, .as-collapsible-error"),
});

function Page({
  errors,
  onForm,
}: {
  errors?: Record<string, string>;
  onForm?: (form: AsFormHandle) => void;
}) {
  const form = useAsForm({ ...useAsFormDef(FormLevelForm, { value: RECORD() as never }), errors });
  onForm?.(form as AsFormHandle);
  return <AsForm form={form} types={types} />;
}

const EVERYWHERE = {
  __form: "Not saved",
  title: "Taken",
  secret: "Hidden one",
  "box.city": "In a closed section",
  "contact.phone": "Of another variant",
  "rows.1.name": "In a row",
  "rows.7.name": "Of no row",
  tilte: "Misspelled",
};
const SHOWN = {
  form: "Not saved",
  banner: [
    "Contact: Of another variant",
    "Name: Of no row",
    "Secret: Hidden one",
    "tilte: Misspelled",
  ],
  fields: ["Taken", "In a closed section", "In a row"],
};
const NOTHING = { form: undefined, banner: [], fields: [] };

describe("an error at a path", () => {
  // WHY: `setErrors({ __form })` and a path without a field showed nothing at all.
  it("shows once, at its field or in the banner: from `setErrors`, and from `errors`", async () => {
    let form!: AsFormHandle;
    const set = await render(<Page onForm={(handle) => void (form = handle)} />);
    form.setErrors(EVERYWHERE);
    await settle();
    expect(shown(set.container)).toEqual(SHOWN);
    form.clearErrors();
    await settle();
    expect(shown(set.container)).toEqual(NOTHING);
    form.setErrors({ __form: "Again", tilte: "Misspelled" });
    await settle();
    await click(button(set.container, "Dismiss"));
    expect(shown(set.container)).toEqual(NOTHING);
    set.unmount();
    const given = await render(<Page errors={EVERYWHERE} />);
    await settle();
    expect(shown(given.container)).toEqual(SHOWN);
  });

  it("is in the HTML of a server only where its field is", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const page = <Page errors={{ title: "Taken" }} />;
    const container = document.body.appendChild(document.createElement("div"));
    container.innerHTML = renderToString(page);
    expect(shown(container)).toEqual({ ...NOTHING, fields: ["Taken"] });
    const root = hydrateRoot(container, page);
    await settle();
    expect(shown(container)).toEqual({ ...NOTHING, fields: ["Taken"] });
    expect(log).not.toHaveBeenCalled();
    root.unmount();
    log.mockRestore();
  });
});

it("a field that leaves the page leaves its error to the banner, and takes it back", async () => {
  const { def, formData } = createAsFormDef(FormLevelForm);
  formData.value = RECORD() as never;
  let form!: AsFormHandle;
  function List() {
    return useAsFormState((state) => state.hiddenErrors).map(({ path, label, message }) => (
      <li key={path}>{`${label}: ${message}`}</li>
    ));
  }
  function Tabs({ onForm }: { onForm: (own: AsFormHandle) => void }) {
    const [tab, setTab] = useState<"title" | "box">("title");
    const own = useAsForm({ def, formData });
    onForm(own as AsFormHandle);
    return (
      <AsFormRoot form={own} types={types}>
        <button onClick={() => setTab(tab === "title" ? "box" : "title")}>Next</button>
        <List />
        <AsField key={tab} field={fieldOf(def, tab)} />
      </AsFormRoot>
    );
  }
  const { container } = await render(<Tabs onForm={(own) => void (form = own)} />);
  const next = () => click(button(container, "Next"));
  const now = () => [texts(container, "li"), shown(container).fields];
  form.setErrors({ title: "Taken" });
  await settle();
  expect(now()).toEqual([[], ["Taken"]]);
  await next();
  expect(now()).toEqual([["Title: Taken"], []]);
  await next();
  expect(now()).toEqual([[], ["Taken"]]);
  input(container.querySelector("input")!, "B");
  await settle();
  await next();
  expect(now()[0]).toEqual([]);
});
