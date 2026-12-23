import { afterEach, expect, it, vi } from "vitest";
import { createFormDef } from "@atscript/ui";
import { createSSRApp, h, nextTick, reactive, type Component } from "vue";
import { renderToString } from "vue/server-renderer";
import AsForm from "../components/as-form.vue";
import { createDefaultTypes } from "../composables/create-default-types";
import { SecretsForm } from "./fixtures/form-features.as";

const loaded = { user: "ada", password: "pw-1", code: "314159", number: 271828, locked: "pw-2" };
const def = createFormDef(SecretsForm);

function page() {
  const formData = reactive({ value: { ...loaded } });
  return createSSRApp({
    render: () => h(AsForm as Component, { def, formData, types: createDefaultTypes() }),
  });
}

afterEach(() => vi.restoreAllMocks());

// WHY: Vue writes the value of a `v-model` into the HTML of a server render. A cache or a tool that
// keeps the page kept the password with it.
it("a loaded password or one-time code is not in the server's HTML, and shows once hydrated", async () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  const html = await renderToString(page());
  expect(html).toContain('value="ada"');
  expect(html).not.toMatch(/pw-1|314159|271828|pw-2/);

  const root = document.body.appendChild(document.createElement("div"));
  root.innerHTML = html;
  const app = page();
  app.mount(root);
  await nextTick();
  const shown = [...root.querySelectorAll("input")].map((input) => input.value);
  expect(shown).toEqual(["ada", "pw-1", "314159", "271828", "pw-2"]);
  expect(root.outerHTML).not.toMatch(/pw-1|314159|271828|pw-2/);
  expect(warn).not.toHaveBeenCalled();
  expect(error).not.toHaveBeenCalled();
  app.unmount();
  root.remove();
});
