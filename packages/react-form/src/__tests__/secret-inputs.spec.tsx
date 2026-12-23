import { StrictMode, useState, type ReactNode } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AsForm, useAsFormDef, useAsTextInput, type UseAsTextInputOptions } from "../index";
import { SecretsForm } from "./fixtures/forms.as";
import { renderForm, types } from "./form-helpers";
import { control, input, render, settle, type } from "./helpers";

afterEach(() => vi.restoreAllMocks());

function Page({ value, onSubmit }: { value?: object; onSubmit?: (data: unknown) => void }) {
  const { def, formData } = useAsFormDef(SecretsForm, { value: value as never });
  return <AsForm def={def} formData={formData} types={types} onSubmit={onSubmit} />;
}

const inputOf = (container: Element, label: string) =>
  control(container, label) as HTMLInputElement;

// WHY: React writes the `value` of an input into its attribute, where what records a page finds it.
describe("a password and a one-time code", () => {
  it("are in the input, not in the HTML", async () => {
    const { container, data } = await renderForm(SecretsForm, { password: "loaded-1" });
    const password = inputOf(container, "Password");
    expect(password.value).toBe("loaded-1");
    await type(password, "hunter2");
    await type(inputOf(container, "Code"), "314159");
    await type(inputOf(container, "Number"), "271828");
    expect(data).toEqual({ password: "hunter2", code: "314159", number: 271828 });
    expect(password.value).toBe("hunter2");
    expect(container.outerHTML).not.toMatch(/hunter2|314159|271828|loaded-1|value="/);
  });

  it("show what the form holds: written by the page, and emptied", async () => {
    const { container, data } = await renderForm(SecretsForm);
    data.password = "from-the-page";
    await settle();
    expect(inputOf(container, "Password").value).toBe("from-the-page");
    data.password = "";
    await settle();
    expect(inputOf(container, "Password").value).toBe("");
    expect(container.outerHTML).not.toContain("from-the-page");
  });

  it("keeps a code with a leading zero while it is typed into a number", async () => {
    const { container, data } = await renderForm(SecretsForm);
    await type(inputOf(container, "Number"), "012");
    expect(data.number).toBe(12);
    expect(inputOf(container, "Number").value).toBe("012");
  });

  it("stay after a reset of the form element, as what the form holds does", async () => {
    const { container, form, data } = await renderForm(SecretsForm);
    await type(inputOf(container, "Password"), "hunter2");
    form.reset();
    await settle();
    expect(data.password).toBe("hunter2");
    expect(inputOf(container, "Password").value).toBe("hunter2");
  });

  it("work in StrictMode", async () => {
    const onSubmit = vi.fn();
    const { container } = await render(
      <StrictMode>
        <Page value={{ password: "loaded-1", code: "1" }} onSubmit={onSubmit} />
      </StrictMode>,
    );
    expect(inputOf(container, "Password").value).toBe("loaded-1");
    await type(inputOf(container, "Password"), "hunter2");
    expect(inputOf(container, "Password").value).toBe("hunter2");
    container.querySelector("form")!.requestSubmit();
    expect(onSubmit.mock.calls[0]![0]).toMatchObject({ password: "hunter2", code: "1" });
  });
});

describe("a password and a one-time code of a server render", () => {
  async function hydrate(node: ReactNode, before?: (container: Element) => void) {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const container = document.body.appendChild(document.createElement("div"));
    const html = renderToString(node);
    container.innerHTML = html;
    before?.(container);
    const root = hydrateRoot(container, node);
    await settle();
    await settle();
    expect(error.mock.calls).toEqual([]);
    return { html, container, unmount: () => root.unmount() };
  }

  it("come with the script, not with the HTML", async () => {
    const { html, container, unmount } = await hydrate(
      <Page value={{ password: "loaded-1", code: "314159" }} />,
    );
    expect(html).not.toMatch(/loaded-1|314159/);
    expect(inputOf(container, "Password").value).toBe("loaded-1");
    expect(inputOf(container, "Code").value).toBe("314159");
    expect(container.outerHTML).not.toMatch(/loaded-1|314159/);
    unmount();
  });

  it("filled in before the script came, are the form's", async () => {
    for (const wrap of [
      (page: ReactNode) => page,
      (page: ReactNode) => <StrictMode>{page}</StrictMode>,
    ]) {
      const onSubmit = vi.fn();
      const { container, unmount } = await hydrate(wrap(<Page onSubmit={onSubmit} />), (page) => {
        inputOf(page, "Password").value = "autofilled";
        inputOf(page, "Code").value = "314159";
      });
      expect(inputOf(container, "Password").value).toBe("autofilled");
      container.querySelector("form")!.requestSubmit();
      expect(onSubmit.mock.calls[0]?.[0]).toMatchObject({ password: "autofilled", code: "314159" });
      unmount();
    }
  });
});

describe("useAsTextInput for a password", () => {
  function Own({
    options,
    change = (text) => text,
  }: {
    options?: UseAsTextInputOptions;
    change?: (text: string) => string;
  }) {
    const [value, setValue] = useState("loaded-1");
    const { inputProps } = useAsTextInput(value, (text) => setValue(change(text)), options);
    return <input {...inputProps} type="password" />;
  }
  const element = (container: Element) => container.querySelector("input")!;

  it("keeps the text out of the HTML of an own input", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const { container } = await render(<Own options={{ type: "password" }} />);
    await type(element(container), "hunter2");
    expect(element(container).value).toBe("hunter2");
    expect(container.outerHTML).not.toMatch(/hunter2|loaded-1/);
    expect(error).not.toHaveBeenCalled();
  });

  it("does so too when nobody told it, and says what to do", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const { container } = await render(<Own />);
    expect(element(container).value).toBe("loaded-1");
    await type(element(container), "hunter2");
    expect(element(container).value).toBe("hunter2");
    expect(container.outerHTML).not.toMatch(/hunter2|loaded-1/);
    expect(error.mock.calls[0]![0]).toContain("useAsTextInput(value, onText, props)");
  });

  it("shows what the parent makes of the text, also when it refuses it", async () => {
    const options = { type: "password" };
    const { container } = await render(<Own options={options} change={() => "loaded-1"} />);
    input(element(container), "loaded-12");
    await settle();
    expect(element(container).value).toBe("loaded-1");
  });
});
