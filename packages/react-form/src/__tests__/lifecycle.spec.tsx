import { Activity, StrictMode, Suspense, use, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { reactive } from "@atscript/ui-core/reactivity";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  AsField,
  AsForm,
  AsFormRoot,
  createAsFormDef,
  useAsField,
  useAsForm,
  useAsFormDef,
  useAsFormState,
  type AsFormHandle,
} from "../index";
import { HiddenForm, ListsForm, ProfileForm, TeamForm, TwoFieldsForm } from "./fixtures/forms.as";
import { types } from "./form-helpers";
import { button, click, control, field, render, section, settle, type } from "./helpers";

const quiet = () => {
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  return () => [...error.mock.calls, ...warn.mock.calls].map((call) => String(call[0]));
};
afterEach(() => vi.restoreAllMocks());

describe("a form in StrictMode", () => {
  it("registers each field once, and works", async () => {
    const complaints = quiet();
    const onSubmit = vi.fn();
    const onError = vi.fn();
    function Page() {
      const { def, formData } = useAsFormDef(TwoFieldsForm);
      return (
        <AsForm def={def} formData={formData} types={types} onSubmit={onSubmit} onError={onError} />
      );
    }
    const { container } = await render(
      <StrictMode>
        <Page />
      </StrictMode>,
    );
    container.querySelector("form")!.requestSubmit();
    expect(onError.mock.calls).toEqual([[[{ path: "first", message: "First is required" }]]]);
    await type(control(container, "First"), "a");
    container.querySelector("form")!.requestSubmit();
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(complaints()).toEqual([]);
  });
});

describe("a form in a hidden Activity", () => {
  it("keeps what was typed and goes on when it shows again", async () => {
    const { def, formData } = createAsFormDef(TwoFieldsForm);
    const onError = vi.fn();
    const page = (mode: "visible" | "hidden") => (
      <Activity mode={mode}>
        <AsForm def={def} formData={formData} types={types} onError={onError} />
      </Activity>
    );
    const { container, rerender } = await render(page("visible"));
    await type(control(container, "First"), "a");
    await rerender(page("hidden"));
    (reactive(formData) as { value: any }).value.second = "meanwhile";
    await rerender(page("visible"));
    expect(control(container, "First").value).toBe("a");
    expect(control(container, "Second").value).toBe("meanwhile");
    await type(control(container, "First"), "");
    container.querySelector("form")!.requestSubmit();
    await settle();
    expect(onError).toHaveBeenCalledTimes(1);
    expect(field(container, "First").querySelector("[role=alert]")).not.toBeNull();
  });
});

describe("a form that suspends", () => {
  it("leaves nothing of a render that was dropped", async () => {
    let arrive!: (value: string) => void;
    const data = new Promise<string>((resolve) => (arrive = resolve));
    const onError = vi.fn();
    const { def, formData } = createAsFormDef(TwoFieldsForm);
    const Late = () => <p>{use(data)}</p>;
    const { container } = await render(
      <Suspense fallback="…">
        <AsForm
          def={def}
          formData={formData}
          types={types}
          onError={onError}
          renderAfter={() => <Late />}
        />
      </Suspense>,
    );
    expect(container.textContent).toBe("…");
    arrive("here");
    // React lets a fallback stand for a while.
    await vi.waitFor(() => expect(container.querySelector("p")).not.toBeNull());
    expect(container.querySelector("p")!.textContent).toBe("here");
    container.querySelector("form")!.requestSubmit();
    expect(onError.mock.calls).toEqual([[[{ path: "first", message: "First is required" }]]]);
  });
});

describe("a form that is taken away at once", () => {
  it("leaves no field behind in a form that stays", async () => {
    let form!: AsFormHandle<any>;
    let show!: (shown: boolean) => void;
    function Page() {
      const { def, formData } = useAsFormDef(TwoFieldsForm);
      form = useAsForm<any>({ def, formData });
      const [shown, setShown] = useState(false);
      show = setShown;
      return (
        <AsFormRoot form={form} types={types}>
          {shown && <AsField field={def.fields[0]!} />}
        </AsFormRoot>
      );
    }
    await render(<Page />);
    flushSync(() => show(true));
    flushSync(() => show(false));
    await settle();
    show(true);
    await settle();
    expect(form.submit()).toEqual({
      ok: false,
      errors: [{ path: "first", message: "First is required" }],
    });
  });
});

describe("hooks alone", () => {
  function Input({ of }: { of: string }) {
    const def = useAsFormDef(TwoFieldsForm).def;
    const made = useAsField<string>(def.fields.find((f) => f.path === of)!);
    return (
      <input
        aria-label={of}
        value={made.value ?? ""}
        onChange={(e) => made.onChange(e.target.value)}
      />
    );
  }

  it("start the form before its fields, whatever the app renders around them", async () => {
    // A derived value and a loaded one are written by the units as they start.
    let form!: AsFormHandle<any>;
    function Page() {
      const { def, formData } = useAsFormDef(TwoFieldsForm, { value: { first: "a", second: "b" } });
      form = useAsForm<any>({ def, formData, trackChanges: true });
      const isDirty = useAsFormState((state) => state.isDirty, form);
      return (
        <AsFormRoot form={form}>
          <form {...form.formProps}>
            <Input of="first" />
            <b>{String(isDirty)}</b>
          </form>
        </AsFormRoot>
      );
    }
    const { container } = await render(<Page />);
    expect(container.querySelector("b")!.textContent).toBe("false");
    await type(container.querySelector("input")!, "");
    expect(container.querySelector("b")!.textContent).toBe("true");
    expect(form.submit()).toMatchObject({ ok: false, errors: [{ path: "first" }] });
  });

  it("say so when they are used outside of a form", async () => {
    quiet();
    const messages: string[] = [];
    window.addEventListener(
      "error",
      (event) => {
        messages.push(event.message);
        event.preventDefault();
      },
      { once: true },
    );
    await render(<Input of="first" />).catch((error: Error) => messages.push(error.message));
    expect(messages.join()).toContain("useAsField works inside <AsForm> or <AsFormRoot> only.");
  });

  it("report a form that no root runs", async () => {
    const complaints = quiet();
    let form!: AsFormHandle<any>;
    function Page() {
      form = useAsForm<any>(useAsFormDef(TwoFieldsForm));
      return null;
    }
    await render(<Page />);
    form.submit();
    expect(complaints().join()).toContain("<AsFormRoot");
  });
});

describe("a server render", () => {
  const page = (type: any, value?: object): ReactNode => {
    function Page() {
      const { def, formData } = useAsFormDef(type as typeof ProfileForm, { value: value as never });
      return <AsForm def={def} formData={formData} types={types} defaultOpenSections />;
    }
    return <Page />;
  };

  it.each([
    ["every input", ProfileForm, { name: "Ada", plan: "paid", address: { city: "Oslo" } }],
    ["rows", TeamForm, { members: [{ name: "Ann", shift: "day", phones: ["1"] }] }],
    [
      "lists and unions",
      ListsForm,
      { words: ["a"], entries: [1, "b"], reference: 3, place: [1, 2] },
    ],
    ["hidden fields", HiddenForm, undefined],
  ])("is taken over by the browser as it is: %s", async (_name, type, value) => {
    const complaints = quiet();
    const html = renderToString(page(type, value));
    const container = document.body.appendChild(document.createElement("div"));
    container.innerHTML = html;
    const before = container.innerHTML;
    const mismatches: unknown[] = [];
    const root = hydrateRoot(container, page(type, value), {
      onRecoverableError: (error) => mismatches.push(error),
    });
    await settle();
    await settle();
    expect(mismatches).toEqual([]);
    expect(complaints()).toEqual([]);
    expect(container.innerHTML).toBe(before);
    root.unmount();
  });

  it("shows data, labels and open sections", () => {
    const html = renderToString(page(ProfileForm, { name: "Ada", address: { city: "Oslo" } }));
    expect(html).toContain('value="Ada"');
    expect(html).toContain('value="Oslo"');
    expect(html).toMatch(/<details[^>]* open=""/);
  });
});

describe("the page after a form is gone", () => {
  it("has no listener of an open menu left", async () => {
    const { def, formData } = createAsFormDef(ListsForm);
    const { container, unmount } = await render(
      <AsForm def={def} formData={formData} types={types} />,
    );
    await click(button(section(container, "Entries"), "Add entry"));
    unmount();
    const event = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
    document.body.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
  });
});
