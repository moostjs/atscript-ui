import type { TAtscriptAnnotatedType } from "@atscript/typescript/utils";
import { createFormDef } from "@atscript/ui";
import { enableAutoUnmount, mount } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createSSRApp, defineComponent, h, nextTick, reactive } from "vue";
import { renderToString } from "vue/server-renderer";
import { COUNTRIES, plainSigns } from "../../../ui-core/src/__tests__/countries";
import AsForm from "../components/as-form.vue";
import { createDefaultTypes } from "../composables/create-default-types";
import { provideAsLocale, useAsLocale } from "../composables/use-as-locale";
import { CountryForm } from "./fixtures/country-form.as";
import { fieldOf } from "./helpers";

enableAutoUnmount(afterEach);
afterEach(() => void vi.restoreAllMocks());

describe.each(COUNTRIES)("an app in $app, a browser in $languages", (country) => {
  it.each(country.written)("%s: %s", async (label, typed, stored, shown) => {
    vi.spyOn(navigator, "languages", "get").mockReturnValue(country.languages);
    const value: Record<string, unknown> = {};
    const formData = reactive({ value });
    const def = createFormDef(CountryForm as unknown as TAtscriptAnnotatedType);
    const Words = defineComponent(() => {
      const { locale } = useAsLocale();
      return () => h("output", locale.value);
    });
    const App = defineComponent({
      setup() {
        provideAsLocale(() => country.app);
        return () => [h(AsForm as never, { def, formData, types: createDefaultTypes() }), h(Words)];
      },
    });
    const page = mount(App, { attachTo: document.body });
    const inputs = () => fieldOf(page, label).findAll<HTMLInputElement>("input");
    const input = inputs()[0]!.element;
    input.focus();
    await nextTick();
    input.value = typed;
    input.setSelectionRange(typed.length, typed.length);
    input.dispatchEvent(new InputEvent("input", { data: typed, bubbles: true }));
    await nextTick();
    (document.activeElement as HTMLElement).blur();
    await nextTick();
    expect(Object.values(formData.value)).toEqual([stored]);
    expect(inputs().map(({ element }) => plainSigns(element.value))).toEqual(shown);
    // What it shows is read back as the same.
    const again = inputs()[0]!.element;
    if (shown.length === 1) {
      again.focus();
      again.dispatchEvent(new InputEvent("input", { data: again.value, bubbles: true }));
      await nextTick();
      expect(Object.values(formData.value)).toEqual([stored]);
    }
    // The words are those of the app.
    expect(page.get("output").text()).toBe(country.app);
  });
});

// WHY: a server does not know the country of the user. Other numbers in the first render of the
// browser would be a mismatch, and what is typed has to be read as it is shown.
it("over the HTML of a server the first render has its numbers, then those of the country", async () => {
  const says = [vi.spyOn(console, "warn"), vi.spyOn(console, "error")];
  const def = createFormDef(CountryForm as unknown as TAtscriptAnnotatedType);
  const formData = reactive({ value: { cents: 123456, weight: "1234.500" } });
  const Form = defineComponent({
    setup() {
      provideAsLocale(() => "de");
      return () => h(AsForm as never, { def, formData, types: createDefaultTypes() });
    },
  });
  const app = () => createSSRApp({ render: () => h(Form) });
  const languages = vi.spyOn(navigator, "languages", "get").mockReturnValue([]);
  const root = document.body.appendChild(document.createElement("div"));
  root.innerHTML = await renderToString(app());
  const shown = () => [...root.querySelectorAll("input")].map(({ value }) => plainSigns(value));
  expect(shown()).toEqual(["1.234", "56", "", "", "1.234", "500", ""]);

  languages.mockReturnValue(["de-CH"]);
  const page = app();
  page.mount(root);
  await nextTick();
  expect(shown()).toEqual(["1’234", "56", "", "", "1’234", "500", ""]);
  for (const said of says) expect(said).not.toHaveBeenCalled();
  page.unmount();
});
