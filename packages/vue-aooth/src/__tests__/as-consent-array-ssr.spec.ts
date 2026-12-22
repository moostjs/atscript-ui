import { createFormDef } from "@atscript/ui";
import { AsForm, createDefaultTypes, type TAsComponentProps } from "@atscript/vue-form";
import { expect, it, vi } from "vitest";
import { createSSRApp, h, nextTick, reactive, type Component, type FunctionalComponent } from "vue";
import { renderToString } from "vue/server-renderer";
import AsConsentArray from "../components/as-consent-array.vue";
import { ConsentForm } from "./fixtures/consent-form.as";

const Consent: FunctionalComponent<TAsComponentProps<string[]>> = (props) =>
  h(AsConsentArray, {
    ...props,
    pendingConsents: [{ id: "tos", text: "Terms", required: "Terms are mandatory" }],
  });
Consent.inheritAttrs = false;

/** Without the empty style the server writes for a shown `v-show`. */
const plain = (html: string) => html.replaceAll(' style=""', "");

// WHY: a server render caches no computed once something changed, so the control's `value ?? []`
// was another array at the field's start: it read as an edit, and the untouched field showed its
// error on the server only.
it.each([
  ["no value", {}],
  ["null", { consents: null }],
])("the server renders an untouched consent group without its error: %s", async (_, value) => {
  const def = createFormDef(ConsentForm);
  const render = () => {
    const formData = reactive({ value: { ...value } });
    return createSSRApp({
      render: () =>
        h(AsForm as Component, {
          def,
          formData,
          types: createDefaultTypes(),
          components: { consent: Consent },
        }),
    });
  };
  const html = await renderToString(render());
  expect(html).toContain("Terms");
  expect(html).not.toContain("mandatory");
  expect(html).not.toContain("alert");

  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  const root = document.createElement("div");
  root.innerHTML = html;
  const app = render();
  app.mount(root);
  await nextTick();
  expect(warn).not.toHaveBeenCalled();
  expect(error).not.toHaveBeenCalled();
  expect(plain(root.innerHTML)).toBe(plain(html));
  warn.mockRestore();
  error.mockRestore();
  app.unmount();
});
