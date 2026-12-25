import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import {
  AsForm,
  AsFormRoot,
  createAsFormDef,
  createAsNestedSectionsStore,
  useAsForm,
  useAsFormDef,
  useAsFormState,
  useAsNestedSections,
  type AsFormHandle,
} from "../index";
import { HiddenForm, ProfileForm, TwoFieldsForm } from "./fixtures/forms.as";
import { renderForm, submit, types } from "./form-helpers";
import { button, choose, click, control, field, render, section, settle, type } from "./helpers";

describe("AsForm", () => {
  it("renders a field for each property, with its texts", async () => {
    const { container } = await renderForm(ProfileForm);
    expect(container.querySelector("h2.as-form-title")!.textContent).toBe("Profile");
    const name = control(container, "Name");
    const shell = field(container, "Name");
    expect(shell.querySelector("label")!.htmlFor).toBe(name.id);
    const described = container.ownerDocument.getElementById(
      name.getAttribute("aria-describedby")!,
    );
    expect(described!.textContent).toBe("As in your passport");
    expect(name.getAttribute("aria-required")).toBe("true");
    expect(control(container, "About you").tagName).toBe("TEXTAREA");
    expect(control(container, "Born").type).toBe("date");
    expect(field(container, "Price").querySelector(".as-prefix")!.textContent).toBe("$");
    expect(container.querySelector(".as-field-missing")).toBeNull();
  });

  it("writes what is typed and chosen into the data", async () => {
    const { container, data } = await renderForm(ProfileForm);
    await type(control(container, "Name"), "Ada");
    await type(control(container, "Seats"), "12");
    await choose(control(container, "Plan", "select"), "paid");
    await click(field(container, "Size").querySelectorAll("input")[1]);
    await click(control(container, "Newsletter"));
    await type(control(container, "Born"), "2020-02-03");
    expect(data).toMatchObject({
      name: "Ada",
      seats: 12,
      plan: "paid",
      size: "M",
      newsletter: true,
      born: "2020-02-03",
    });
  });

  it("shows data the app changes itself", async () => {
    const { container, data } = await renderForm(ProfileForm);
    data.name = "Grace";
    data.address = { city: "Oslo" };
    await settle();
    expect(control(container, "Name").value).toBe("Grace");
    expect(control(section(container, "Address"), "City").value).toBe("Oslo");
  });

  it("refuses an invalid submit, shows the errors, and sends the data once they are mended", async () => {
    const onSubmit = vi.fn();
    const onError = vi.fn();
    const { container, form } = await renderForm(TwoFieldsForm, {}, { onSubmit, onError });
    await submit(form);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(onError).toHaveBeenCalledWith([{ path: "first", message: "First is required" }]);
    const first = control(container, "First");
    expect(first.getAttribute("aria-invalid")).toBe("true");
    expect(field(container, "First").querySelector("[role=alert]")!.textContent).toBe(
      "First is required",
    );
    await type(first, "x");
    await submit(form);
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit.mock.calls[0]![0]).toMatchObject({ first: "x" });
  });

  it("hides an error of the app when its field is edited, and shows a new one", async () => {
    const { container, set } = await renderForm(TwoFieldsForm, { first: "a" });
    await set({ errors: { first: "Taken" } });
    const errorOf = () => field(container, "First").querySelector("[role=alert]")?.textContent;
    expect(errorOf()).toBe("Taken");
    await type(control(container, "First"), "ab");
    expect(errorOf()).toBeUndefined();
    await set({ errors: { first: "Also taken" } });
    expect(errorOf()).toBe("Also taken");
  });

  it("lists the errors of hidden fields in the banner, which can be dismissed", async () => {
    const { container, form } = await renderForm(HiddenForm);
    expect(field(container, "Code").style.display).toBe("none");
    await submit(form);
    const banner = container.querySelector(".as-form-error")!;
    expect(banner.textContent).toContain("Code: Code is missing");
    await click(button(banner, "Dismiss"));
    expect(container.querySelector(".as-form-error")).toBeNull();
  });

  it("follows a rule that hides a field", async () => {
    const { container } = await renderForm(HiddenForm);
    expect(field(container, "Details").style.display).toBe("none");
    await type(control(container, "Kind"), "long");
    expect(field(container, "Details").style.display).toBe("");
  });

  it("puts pushed down fields below the submit button and reports their action", async () => {
    const onAction = vi.fn();
    const { container } = await renderForm(ProfileForm, { name: "Ada" }, { onAction });
    const ask = button(container, "Ask us");
    const submitButton = container.querySelector(".as-submit-btn")!;
    expect(submitButton.compareDocumentPosition(ask)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(ask.parentElement!.textContent).toBe("Need help?Ask us");
    await click(ask);
    expect(onAction).toHaveBeenCalledWith("help", expect.objectContaining({ name: "Ada" }));
  });

  it("locks the form while it loads", async () => {
    const { container, form, set } = await renderForm(TwoFieldsForm);
    expect(form.hasAttribute("inert")).toBe(false);
    await set({ loading: true });
    expect(form.hasAttribute("inert")).toBe(true);
    expect(container.querySelector(".as-form-overlay-icon")).not.toBeNull();
    expect(container.querySelector<HTMLButtonElement>(".as-submit-btn")!.disabled).toBe(true);
  });

  it("gives the focus back after loading", async () => {
    const { container, form, set } = await renderForm(TwoFieldsForm);
    const second = control(container, "Second");
    second.focus();
    await set({ loading: true });
    // happy-dom keeps the focus in an inert element.
    second.blur();
    await set({ loading: false });
    expect(form.contains(document.activeElement)).toBe(true);
    expect(document.activeElement).toBe(second);
  });

  it("passes other attributes to the form element", async () => {
    const { def, formData } = createAsFormDef(TwoFieldsForm);
    const { container } = await render(
      <AsForm
        def={def}
        formData={formData}
        types={types}
        id="f"
        className="mine"
        data-testid="t"
      />,
    );
    const form = container.querySelector("form")!;
    expect([form.id, form.className, form.dataset.testid]).toEqual(["f", "as-form mine", "t"]);
  });
});

describe("the render props of AsForm", () => {
  it("get the state of the form, and stand in for our markup", async () => {
    const { def, formData } = createAsFormDef(TwoFieldsForm);
    const { container } = await render(
      <AsForm
        def={def}
        formData={formData}
        types={types}
        trackChanges
        renderHeader={({ isDirty }) => <i>{isDirty ? "changed" : "clean"}</i>}
        renderSubmit={({ text, submitDisabled }) => (
          <button disabled={submitDisabled}>{text}!</button>
        )}
        renderError={({ message, dismiss }) => <b onClick={dismiss}>{message}</b>}
        errors={{ __form: "No connection" }}
      />,
    );
    expect(container.querySelector("i")!.textContent).toBe("clean");
    expect(container.querySelector("button")!.textContent).toBe("Submit!");
    await type(control(container, "First"), "x");
    expect(container.querySelector("i")!.textContent).toBe("changed");
    expect(container.querySelector("b")!.textContent).toBe("No connection");
    await click(container.querySelector("b"));
    expect(container.querySelector("b")).toBeNull();
  });
});

describe("useAsForm", () => {
  it("hands out a handle that stays the same, for the page around the form", async () => {
    const handles = new Set<unknown>();
    const saved = vi.fn();
    function Page() {
      const { def, formData } = useAsFormDef(TwoFieldsForm, {
        data: { first: "a", second: "b" },
      });
      const form = useAsForm({ def, formData, trackChanges: true });
      handles.add(form);
      const isDirty = useAsFormState((state) => state.isDirty, form);
      return (
        <>
          <AsForm form={form} types={types} hideSubmit />
          <button disabled={!isDirty} onClick={() => saved(form.getPatch())}>
            Save
          </button>
          <button onClick={() => void form.revert()}>Undo</button>
        </>
      );
    }
    const { container } = await render(<Page />);
    expect(button(container, "Save").disabled).toBe(true);
    await type(control(container, "Second"), "c");
    expect(button(container, "Save").disabled).toBe(false);
    await click(button(container, "Save"));
    expect(saved).toHaveBeenCalledWith({ second: "c" });
    await click(button(container, "Undo"));
    expect(control(container, "Second").value).toBe("b");
    expect(button(container, "Save").disabled).toBe(true);
    expect(handles.size).toBe(1);
  });

  it("useAsFormState renders who selects the whole state", async () => {
    function Page() {
      const { def, formData } = useAsFormDef(TwoFieldsForm, { data: { first: "a", second: "b" } });
      const form = useAsForm({ def, formData, trackChanges: true });
      const { isDirty } = useAsFormState((state) => state, form);
      return (
        <>
          <AsForm form={form} types={types} />
          <output>{String(isDirty)}</output>
        </>
      );
    }
    const { container } = await render(<Page />);
    await type(control(container, "Second"), "c");
    expect(container.querySelector("output")!.textContent).toBe("true");
  });

  // WHY: only the form's own button was disabled; everything else sent the record a second time.
  it("sends one record while it is loading: a button outside, Enter, `submit()`", async () => {
    const sent = vi.fn();
    const results = vi.fn();
    function Page() {
      const [saving, setSaving] = useState(false);
      const { def, formData } = useAsFormDef(TwoFieldsForm, { data: { first: "a", second: "b" } });
      const form = useAsForm({
        def,
        formData,
        loading: saving,
        onSubmit: (data) => {
          sent(data);
          setSaving(true);
        },
      });
      return (
        <>
          <AsForm form={form} types={types} id="record" hideSubmit />
          <button form="record">Save</button>
          <button onClick={() => results(form.submit())}>Send</button>
        </>
      );
    }
    const { container } = await render(<Page />);
    await click(button(container, "Save"));
    await click(button(container, "Save"));
    container.querySelector("form")!.requestSubmit();
    button(container, "Send").click();
    expect(sent).toHaveBeenCalledTimes(1);
    expect(results).toHaveBeenCalledWith({ ok: false, errors: [] });
  });

  it("keeps what is typed during a save as an edit, also the text from before it", async () => {
    let answer!: () => void;
    const sent: unknown[] = [];
    function Page() {
      const { def, formData } = useAsFormDef(TwoFieldsForm, {
        data: { first: "A", second: "b" },
        mode: "edit",
      });
      const form = useAsForm({ def, formData, trackChanges: true, onSubmit: save });
      const isDirty = useAsFormState((state) => state.isDirty, form);
      async function save() {
        const { data } = form.getState();
        sent.push(form.getPatch());
        await new Promise<void>((resolve) => (answer = resolve));
        form.rebase(data);
        form.rebaseOnto({ ...data, second: "from the server" });
      }
      return (
        <>
          <AsForm form={form} types={types} />
          <button onClick={form.rebase}>Keep</button>
          <output>{isDirty ? "changed" : "clean"}</output>
        </>
      );
    }
    const { container } = await render(<Page />);
    const first = control(container, "First");
    await type(first, "B");
    await submit(container.querySelector("form")!);
    await type(first, "A");
    answer();
    await settle();
    expect(control(container, "First")).toBe(first);
    expect(first.value).toBe("A");
    expect(control(container, "Second").value).toBe("from the server");
    expect(container.querySelector("output")!.textContent).toBe("changed");
    await submit(container.querySelector("form")!);
    expect(sent).toEqual([{ first: "B" }, { first: "A" }]);
    // A click handler: the event is no snapshot.
    await click(button(container, "Keep"));
    expect(container.querySelector("output")!.textContent).toBe("clean");
  });

  it("returns the outcome of a submit", async () => {
    let form!: AsFormHandle;
    function Page() {
      const { def, formData } = useAsFormDef(TwoFieldsForm);
      const made = useAsForm({ def, formData });
      form = made as unknown as AsFormHandle;
      return <AsForm form={made} types={types} />;
    }
    const { container } = await render(<Page />);
    expect(form.submit()).toMatchObject({ ok: false });
    await type(control(container, "First"), "x");
    expect(form.submit()).toMatchObject({ ok: true, data: { first: "x" } });
  });

  it("gives a reset form new fields, and the focus to the first of them", async () => {
    let form!: AsFormHandle<any>;
    function Page() {
      const { def, formData } = useAsFormDef(TwoFieldsForm);
      form = useAsForm<any>({ def, formData });
      return <AsForm form={form} types={types} />;
    }
    const { container } = await render(<Page />);
    await type(control(container, "Second"), "x");
    await form.reset();
    await settle();
    expect(control(container, "Second").value).toBe("");
    expect(document.activeElement).toBe(control(container, "First"));
  });
});

describe("useAsFormDef", () => {
  it("edits a copy, and loads another object it is given", async () => {
    const one = { first: "one", second: "" };
    let load!: (value: typeof one) => void;
    function Page() {
      const [value, setValue] = useState(one);
      load = setValue;
      const { def, formData } = useAsFormDef(TwoFieldsForm, { data: value });
      return <AsForm def={def} formData={formData} types={types} />;
    }
    const { container } = await render(<Page />);
    await type(control(container, "First"), "changed");
    expect(one.first).toBe("one");
    load({ first: "two", second: "" });
    await settle();
    expect(control(container, "First").value).toBe("two");
  });
});

describe("sections", () => {
  it("open with a store of the page, which also opens and closes them all", async () => {
    function Page() {
      const [sections] = useState(() => createAsNestedSectionsStore());
      const { def, formData } = useAsFormDef(ProfileForm);
      const { expandAll, collapseAll, allOpen } = useAsNestedSections(sections);
      return (
        <>
          <button onClick={allOpen ? collapseAll : expandAll}>{allOpen ? "Close" : "Open"}</button>
          <AsForm def={def} formData={formData} types={types} sections={sections} />
        </>
      );
    }
    const { container } = await render(<Page />);
    const address = section(container, "Address");
    expect(address.open).toBe(false);
    await click(button(container, "Open"));
    expect(address.open).toBe(true);
    await click(button(container, "Close"));
    expect(address.open).toBe(false);
  });

  it("count the errors inside a closed one", async () => {
    const { container, form } = await renderForm(ProfileForm, { name: "Ada" });
    await submit(form);
    const address = section(container, "Address");
    // A refused submit opens the sections with errors.
    expect(address.open).toBe(true);
    address.open = false;
    address.dispatchEvent(new Event("toggle"));
    await settle();
    expect(address.querySelector(".as-collapsible-error-badge")!.textContent).toBe("1");
  });

  it("switch an optional object on, with the focus in it, and off", async () => {
    const { container, data } = await renderForm(ProfileForm);
    await click(button(container, "Add Billing"));
    await settle();
    const billing = section(container, "Billing");
    expect(billing.open).toBe(true);
    expect(document.activeElement).toBe(control(billing, "Company"));
    await click(button(billing, "Unset Billing"));
    expect(data.billing).toBeUndefined();
    expect(button(container, "Add Billing")).toBeDefined();
  });
});

describe("a technical optional field", () => {
  it("shows Not set, takes the focus when switched on, and stays while it is edited", async () => {
    const { container, data } = await renderForm(ProfileForm);
    const shell = field(container, "Nickname");
    const placeholder = shell.querySelector<HTMLElement>("[role=button]")!;
    expect(placeholder.textContent).toBe("Not set");
    await click(placeholder);
    const nickname = control(container, "Nickname");
    expect(document.activeElement).toBe(nickname);
    await type(nickname, "Ad");
    await type(nickname, "");
    expect(data.nickname).toBeUndefined();
    // Emptied, it is not set, and still here for the next key.
    expect(control(container, "Nickname")).toBe(nickname);
    nickname.blur();
    await settle();
    expect(field(container, "Nickname").querySelector("input")).toBeNull();
  });
});

describe("AsFormRoot", () => {
  it("keeps nothing of the form before when it gets another one", async () => {
    function Page({ of }: { of: "a" | "b" }) {
      const a = useAsForm({ def: useAsFormDef(TwoFieldsForm).def });
      const b = useAsForm({ def: useAsFormDef(HiddenForm).def });
      return (
        <AsFormRoot form={of === "a" ? a : b} types={types}>
          {(state) => <p>{state.submitText}</p>}
        </AsFormRoot>
      );
    }
    const { container, rerender } = await render(<Page of="a" />);
    await rerender(<Page of="b" />);
    expect(container.textContent).toBe("Submit");
  });
});
