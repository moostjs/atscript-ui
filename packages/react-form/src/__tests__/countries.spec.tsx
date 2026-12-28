import type { TAtscriptAnnotatedType } from "@atscript/typescript/utils";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { COUNTRIES, plainSigns } from "../../../ui-core/src/__tests__/countries";
import { AsForm, AsLocaleProvider, createAsFormDef, useAsLocale } from "../index";
import { CountryForm } from "./fixtures/country-form.as";
import { types } from "./form-helpers";
import { field, input, render, settle } from "./helpers";

afterEach(() => void vi.restoreAllMocks());

describe.each(COUNTRIES)("an app in $app, a browser in $languages", (country) => {
  it.each(country.written)("%s: %s", async (label, typed, stored, shown) => {
    vi.spyOn(navigator, "languages", "get").mockReturnValue(country.languages);
    const { def, formData } = createAsFormDef(CountryForm as unknown as TAtscriptAnnotatedType);
    const Words = () => <output>{useAsLocale().locale}</output>;
    const { container } = await render(
      <AsLocaleProvider locale={country.app}>
        <AsForm def={def} formData={formData} types={types} />
        <Words />
      </AsLocaleProvider>,
    );
    const inputs = () => [...field(container, label).querySelectorAll<HTMLInputElement>("input")];
    const [element] = inputs();
    element!.focus();
    await settle();
    input(element!, typed, { data: typed });
    await settle();
    (document.activeElement as HTMLElement).blur();
    await settle();
    const written = () => Object.values(formData.value as object).filter((v) => v !== undefined);
    expect(written()).toEqual([stored]);
    expect(inputs().map((one) => plainSigns(one.value))).toEqual(shown);
    // The words are those of the app.
    expect(container.querySelector("output")!.textContent).toBe(country.app);
  });
});

// WHY: a server does not know the country of the user. Other numbers in the first render of the
// browser would be a mismatch, and what is typed has to be read as it is shown.
it("over the HTML of a server the first render has its numbers, then those of the country", async () => {
  const says = [vi.spyOn(console, "warn"), vi.spyOn(console, "error")];
  const page = () => {
    const { def, formData } = createAsFormDef(CountryForm as unknown as TAtscriptAnnotatedType);
    Object.assign(formData.value as object, { cents: 123456, weight: "1234.500" });
    return (
      <AsLocaleProvider locale="de">
        <AsForm def={def} formData={formData} types={types} />
      </AsLocaleProvider>
    );
  };
  const languages = vi.spyOn(navigator, "languages", "get").mockReturnValue([]);
  const root = document.body.appendChild(document.createElement("div"));
  root.innerHTML = renderToString(page());
  const shown = () => [...root.querySelectorAll("input")].map(({ value }) => plainSigns(value));
  expect(shown()).toEqual(["1.234", "56", "", "", "1.234", "500", ""]);

  languages.mockReturnValue(["de-CH"]);
  const mismatches: unknown[] = [];
  const app = hydrateRoot(root, page(), { onRecoverableError: (error) => mismatches.push(error) });
  await settle();
  await settle();
  expect(shown()).toEqual(["1’234", "56", "", "", "1’234", "500", ""]);
  expect(mismatches).toEqual([]);
  for (const said of says) expect(said).not.toHaveBeenCalled();
  app.unmount();
});
