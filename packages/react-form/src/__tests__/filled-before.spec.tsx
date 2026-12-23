import { StrictMode, type ReactNode } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  AsFormRoot,
  AsForm,
  fieldOf,
  useAsField,
  useAsForm,
  useAsFormDef,
  type UseAsFormOptions,
} from "../index";
import type { FormFieldDef } from "@atscript/ui";
import { ProfileForm } from "./fixtures/forms.as";
import { types } from "./form-helpers";
import { control, input, render, settle } from "./helpers";

afterEach(() => vi.restoreAllMocks());

const VALUE = {
  name: "Ada",
  about: "one\r\ntwo",
  seats: 2,
  weight: 1.5,
  price: "1234.50",
  born: "2020-01-02",
  newsletter: false,
  plan: "free",
  size: "S",
  fixed: "f",
  address: { city: "Rome" },
};

function Page({
  value,
  ...props
}: Pick<UseAsFormOptions, "onSubmit" | "onChange"> & { value?: object }) {
  const { def, formData } = useAsFormDef(ProfileForm, { value: { ...VALUE, ...value } as never });
  return <AsForm def={def} formData={formData} types={types} trackChanges {...(props as object)} />;
}

/** The server's page, `fill`ed in before React takes it over. */
async function hydrate(node: ReactNode, fill?: (page: Element) => void) {
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  const container = document.body.appendChild(document.createElement("div"));
  container.innerHTML = renderToString(node);
  fill?.(container);
  const root = hydrateRoot(container, node);
  await settle();
  await settle();
  expect(error.mock.calls).toEqual([]);
  return { container, unmount: () => root.unmount() };
}

const wraps = {
  plain: (page: ReactNode) => page,
  StrictMode: (page: ReactNode) => <StrictMode>{page}</StrictMode>,
};

// WHY: it stayed on the page, and the form submitted the values of the server.
describe.each(Object.entries(wraps))("what is filled in before the script (%s)", (_name, wrap) => {
  it("is the form's, in every kind of input", async () => {
    const onSubmit = vi.fn();
    const { container, unmount } = await hydrate(
      wrap(<Page value={{ about: "" }} onSubmit={onSubmit} />),
      (page) => {
        const fill = (label: string, value: string) => (control(page, label).value = value);
        fill("Name", "Grace");
        fill("Seats", "7");
        fill("Weight", "2.5");
        fill("Born", "2021-03-04");
        fill("About you", "three");
        page.querySelector<HTMLInputElement>(".as-decimal-integer")!.value = "99";
        control(page, "Newsletter").checked = true;
        control(page, "Plan", "select").value = "paid";
        page.querySelector<HTMLInputElement>("input[type=radio][value=M]")!.checked = true;
      },
    );
    expect(control(container, "Name").value).toBe("Grace");
    container.querySelector("form")!.requestSubmit();
    expect(onSubmit.mock.calls[0]?.[0]).toMatchObject({
      name: "Grace",
      about: "three",
      seats: 7,
      weight: 2.5,
      price: "99.50",
      born: "2021-03-04",
      newsletter: true,
      plan: "paid",
      size: "M",
    });
    unmount();
  });

  it("tells a field once, and one that is as it was nothing", async () => {
    const heard: string[] = [];
    function Own({ field }: { field: FormFieldDef }) {
      const { value, onChange, name } = useAsField<string>(field);
      return (
        <input
          name={name}
          value={value ?? ""}
          onChange={({ currentTarget }) => {
            heard.push(`${name}: ${currentTarget.value}`);
            onChange(currentTarget.value);
          }}
        />
      );
    }
    function OwnPage() {
      const { def, formData } = useAsFormDef(ProfileForm, { value: VALUE as never });
      const form = useAsForm({ def, formData });
      return (
        <AsFormRoot form={form}>
          <form {...form.formProps}>
            <Own field={fieldOf(def, "name")} />
            <Own field={fieldOf(def, "plan")} />
          </form>
        </AsFormRoot>
      );
    }
    const { container, unmount } = await hydrate(wrap(<OwnPage />), (page) => {
      const name = page.querySelector<HTMLInputElement>("input[name=name]")!;
      name.focus();
      name.value = "Grace";
      name.setSelectionRange(2, 3);
    });
    const name = container.querySelector<HTMLInputElement>("input[name=name]")!;
    expect(heard).toEqual(["name: Grace"]);
    // The user goes on typing.
    expect([name.value, name.selectionStart, name.selectionEnd]).toEqual(["Grace", 2, 3]);
    input(name, "Graces");
    await settle();
    expect(heard).toEqual(["name: Grace", "name: Graces"]);
    unmount();
  });
});

it("a page that is as the server sent it, and one without a server, are left alone", async () => {
  const onChange = vi.fn();
  const listened = vi.fn();
  document.addEventListener("input", listened, true);
  const { unmount } = await hydrate(<Page onChange={onChange} />);
  unmount();
  await render(<Page onChange={onChange} />);
  await settle();
  document.removeEventListener("input", listened, true);
  expect(onChange).not.toHaveBeenCalled();
  expect(listened).not.toHaveBeenCalled();
});
