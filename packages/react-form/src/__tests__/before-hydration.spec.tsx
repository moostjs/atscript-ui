import type { ComponentProps } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AsForm, AsFormRoot, useAsForm, useAsFormDef } from "../index";
import { SecretsForm } from "./fixtures/forms.as";
import { types } from "./form-helpers";

// WHY: a form submitted before the page's script ran was a GET, with the password in the address.
describe("a form on a server", () => {
  const tagOf = (html: string) => /<form[^>]*>/.exec(html)![0];

  it("is a POST, unless the app says otherwise", () => {
    function Page(props: Pick<ComponentProps<typeof AsForm>, "method" | "action">) {
      return <AsForm {...useAsFormDef(SecretsForm)} types={types} {...props} />;
    }
    expect(tagOf(renderToString(<Page />))).toContain('method="post"');
    const own = tagOf(renderToString(<Page method="get" action="/search" />));
    expect(own).toContain('method="get"');
    expect(own).toContain('action="/search"');
    expect(own).not.toContain("post");
  });

  it("is one too when the app writes the form element", () => {
    function Page() {
      const form = useAsForm(useAsFormDef(SecretsForm));
      return (
        <AsFormRoot form={form}>
          <form {...form.formProps} />
        </AsFormRoot>
      );
    }
    expect(tagOf(renderToString(<Page />))).toContain('method="post"');
  });
});
