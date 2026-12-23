import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { AsForm, createAsFormDef, createDefaultTypes } from "@atscript/react-form";
import { click, settle } from "../../../react-form/src/__tests__/helpers";
import {
  AsConsentArray,
  useAsConsentArray,
  type AsConsentArrayItem,
  type AsConsentArrayProps,
} from "../index";
import { ConsentsForm, LabelledConsentsForm } from "./fixtures/aooth-forms.as";
import { renderForm } from "./form-helpers";

const consents: AsConsentArrayItem[] = [
  { id: "tos", text: "I accept the [terms](https://a.b/terms)", required: "Terms are mandatory" },
  { id: "privacy", text: "I accept the privacy policy", required: "Privacy is mandatory" },
  { id: "news", text: "Send me news, see [this](javascript:alert)" },
];

const Consents = (props: AsConsentArrayProps) => (
  <AsConsentArray {...props} pendingConsents={consents} />
);

const boxes = (root: ParentNode) => [...root.querySelectorAll<HTMLInputElement>("input")];
const errors = (root: ParentNode) =>
  [...root.querySelectorAll("[role=alert]")].map((element) => element.textContent);

describe("AsConsentArray", () => {
  it("shows each consent with its links, and only safe ones", async () => {
    const { container } = await renderForm(ConsentsForm, Consents);
    expect(boxes(container)).toHaveLength(3);
    const labels = [...container.querySelectorAll("label")];
    expect(labels.map((label) => label.textContent)).toEqual([
      "I accept the terms",
      "I accept the privacy policy",
      "Send me news, see [this](javascript:alert)",
    ]);
    const links = [...container.querySelectorAll("a")];
    expect(links.map((link) => [link.href, link.target, link.rel])).toEqual([
      ["https://a.b/terms", "_blank", "noopener noreferrer"],
    ]);
    expect(boxes(container).map((box) => box.getAttribute("aria-required"))).toEqual([
      "true",
      "true",
      null,
    ]);
  });

  it("keeps the ticked ids in the order of the clicks", async () => {
    const { container, data } = await renderForm(ConsentsForm, Consents);
    const [tos, privacy, news] = boxes(container);
    await click(privacy);
    await click(news);
    await click(tos);
    expect(data.consents).toEqual(["privacy", "news", "tos"]);
    await click(news);
    expect(data.consents).toEqual(["privacy", "tos"]);
    expect(news!.checked).toBe(false);
  });

  it("shows nothing without consents, and a label only where the field has one", async () => {
    const none = await renderForm(ConsentsForm, AsConsentArray);
    expect(none.container.querySelector(".as-consent-array")).toBeNull();
    const plain = await renderForm(ConsentsForm, Consents);
    expect(plain.container.querySelector(".as-field-label")).toBeNull();
    const labelled = await renderForm(LabelledConsentsForm, Consents);
    expect(labelled.container.querySelector(".as-field-label")!.textContent).toBe(
      "Before we go on",
    );
  });

  it("refuses a submit until the required ones are ticked, each with its own message", async () => {
    const onSubmit = vi.fn();
    const onError = vi.fn();
    const { container, form } = await renderForm(ConsentsForm, Consents, { onSubmit, onError });
    form.requestSubmit();
    await settle();
    expect(onError).toHaveBeenCalledWith([{ path: "consents", message: "Terms are mandatory" }]);
    expect(errors(container)).toEqual(["Terms are mandatory", "Privacy is mandatory"]);
    const [tos, privacy] = boxes(container);
    expect(document.getElementById(tos!.getAttribute("aria-describedby")!)!.textContent).toBe(
      "Terms are mandatory",
    );
    await click(tos);
    expect(errors(container)).toEqual(["Privacy is mandatory"]);
    await click(privacy);
    form.requestSubmit();
    await settle();
    expect(onSubmit).toHaveBeenCalledWith({ consents: ["tos", "privacy"] });
  });

  // WHY: the change was reported at every checkbox passed by.
  it("is one field: left, validated and reported once", async () => {
    const onChange = vi.fn();
    const { container, set } = await renderForm(ConsentsForm, Consents, {
      onChange,
      errors: { consents: "Refused" },
    });
    const group = container.querySelector(".as-consent-array")!;
    expect(group.classList).toContain("error");
    const [tos, privacy] = boxes(container);
    tos!.focus();
    await click(tos);
    privacy!.focus();
    await click(privacy);
    expect(group.classList).not.toContain("error");
    expect(onChange).not.toHaveBeenCalled();
    privacy!.blur();
    expect(onChange.mock.calls.map((args) => args.slice(0, 3))).toEqual([
      ["update", "consents", ["tos", "privacy"]],
    ]);
    await set({ errors: { consents: "Refused again" } });
    expect(group.classList).toContain("error");
    expect(errors(container)).toEqual([]);
  });

  it("cannot be ticked while the field is locked", async () => {
    const Locked = (props: AsConsentArrayProps) => <Consents {...props} readonly />;
    const { container } = await renderForm(ConsentsForm, Locked);
    expect(boxes(container).every((box) => box.disabled)).toBe(true);
  });

  it("renders on a server", () => {
    const { def, formData } = createAsFormDef(ConsentsForm);
    const html = renderToString(
      <AsForm
        def={def}
        formData={formData}
        types={createDefaultTypes()}
        components={{ consents: Consents }}
      />,
    );
    expect(html.match(/type="checkbox"/g)).toHaveLength(3);
  });

  it("works with markup of the app alone", async () => {
    function Own(props: AsConsentArrayProps) {
      const { rows, groupProps } = useAsConsentArray({ ...props, pendingConsents: consents });
      return (
        <fieldset {...groupProps}>
          {rows.map(({ item, error, inputProps }) => (
            <p key={item.id}>
              <input type="checkbox" {...inputProps} />
              {error && <b role="alert">{error}</b>}
            </p>
          ))}
        </fieldset>
      );
    }
    const { container, form, data } = await renderForm(ConsentsForm, Own);
    form.requestSubmit();
    await settle();
    expect(errors(container)).toEqual(["Terms are mandatory", "Privacy is mandatory"]);
    await click(boxes(container)[0]);
    expect(data.consents).toEqual(["tos"]);
  });
});
