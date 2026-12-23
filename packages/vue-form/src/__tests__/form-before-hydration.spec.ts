// @vitest-environment node
import { createFormDef } from "@atscript/ui";
import { expect, it } from "vitest";
import { createSSRApp, h } from "vue";
import { renderToString } from "vue/server-renderer";
import AsForm from "../components/as-form.vue";
import { createDefaultTypes } from "../composables/create-default-types";
import { RefOtherForm } from "./fixtures/ref-forms.as";

const formTag = async (attrs: Record<string, string> = {}) => {
  const def = createFormDef(RefOtherForm);
  const types = createDefaultTypes();
  const html = await renderToString(
    createSSRApp({ render: () => h(AsForm, { def, types, ...attrs }) }),
  );
  return /<form[^>]*>/.exec(html)![0];
};

// WHY: a form submitted before the page's script ran was a GET, with the password in the address.
it("a server renders the form as a POST, unless the app says otherwise", async () => {
  expect(await formTag()).toContain('method="post"');
  const own = await formTag({ method: "get", action: "/search" });
  expect(own).toContain('method="get"');
  expect(own).toContain('action="/search"');
  expect(own).not.toContain("post");
});
