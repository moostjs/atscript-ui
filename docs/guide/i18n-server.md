---
description: Serve tables, workflow forms and errors in the language of each user with a Moost server, and hand the texts of a server render to the browser.
---

# Translations on the Server

A table and a workflow get their texts from your server: labels, options, messages and errors. The browser only says which language it wants, with the header `Accept-Language`. It sends the [locale that you gave](./i18n#provideaslocale-getter-translate). This page is for a server with [Moost](https://moost.org/moost/what).

## Give the server its translations

```ts
// src/server/texts.ts
import { AS_UI_MESSAGES } from "@atscript/ui/messages";
import { registerMessages, setTranslator } from "moost";

registerMessages(AS_UI_MESSAGES);

setTranslator({
  en: {}, // the language of your types comes first: it is the default
  de: {
    Due: "Fällig am", // a text that you wrote: by itself
    MIN: "Mindestens {min}", // the message of a rule: by its code
    UI_CANCEL: "Abbrechen", // a built-in text of the page: by its code
  },
});
```

Import this file where your server starts, before it listens. `setTranslator` also takes a function, for [a library such as i18next](https://moost.org/moost/i18n#use-a-translation-library). How Moost chooses [the language of a request](https://moost.org/moost/i18n#the-language-of-a-request) is in its docs, too.

[`registerMessages(AS_UI_MESSAGES)`](https://moost.org/moost/i18n-templates#give-the-messages-to-a-client) makes the server send the [built-in texts](./i18n#what-there-is-to-translate) too, so that you translate them in one place. With `@atscript/moost-wf` in your server you can leave it out: that package does it.

::: danger Registered templates are public
Every text registered with `registerMessages` is sent to the browser, with each table and each form. Register only texts that every user may see.
:::

## What is translated

| What                                                                                   | Looked up by                                                                                                                  |
| -------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Texts of a type: `@meta.label`, `@meta.description`, `@ui.*` texts, messages of rules  | the text                                                                                                                      |
| Validation errors                                                                      | the [code](https://atscript.dev/packages/typescript/validation-reference#error-codes) of the error, such as `MIN`             |
| A record that exists already, or a reference to none                                   | `UI_FORM_RECORD_EXISTS`, `UI_FORM_NOT_FOUND`, `UI_FORM_NOT_FOUND_TOGETHER`, by [the form](/forms/errors#labels-of-the-fields) |
| Titles and questions of [table actions](https://db.atscript.dev/http/i18n#message-ids) | the text                                                                                                                      |
| `requireInput({ errors, formMessage })` in a workflow                                  | the text that you pass                                                                                                        |
| Message and buttons of [`finishWf` and `abortWf`](/workflows/finish-screens)           | the text that you pass                                                                                                        |

Not translated are:

- **Values.** The values of options, the state of a workflow, and the `reason` of `abortWf` are data. Put what the user should read into `message`.
- **Labels made from the name of a field.** Without `@meta.label`, `customerId` shows as "Customer Id" in every language.
- **Texts that you put together yourself.** In a [function of a type](/forms/dynamic-fields#texts-in-the-users-language) write `t("Hello {name}", { name })`, not `"Hello " + name`.

Pass source texts to `finishWf` and `requireInput`, and let the server translate them.

## Tables, value help and action forms

`@atscript/moost-db` translates what it sends: columns, options, actions and errors. Tables, pickers and the forms of actions ask for it in the locale of your app, and so do [saved views](/tables/presets). The details of the server are in [Translations](https://db.atscript.dev/http/i18n) of Atscript DB.

With a [client factory of your own](/api/ui#client-factory), pass on the options that it gets. The locale is one of them:

```ts
import { Client } from "@atscript/db-client";
import type { ClientFactory } from "@atscript/ui";

const clientFactory: ClientFactory = (url, options) =>
  new Client(url, { ...options, headers: { "X-Shop": "berlin" } });
```

If it keeps its clients, keep one for each address **and** locale.

### Tables without workflows

A server without `@atscript/moost-wf` has to register the built-in texts itself, as in the first example. Otherwise the page looks up its own buttons and menus in your app only, and shows English where you have no text.

## Workflows

`<AsWfForm>` asks in the locale of your app, and shows what the server answers. A form is translated once for each language and then kept, for every language in your translations.

If a text depends on more than the language, on the customer or the role of the user for example, a kept form would show the text of somebody else. Serve the source texts of this form then:

```ts fragment
@Step("review")
review(@WfInput({ translate: false }) input?: Review) { … }
```

`useAtscriptWf(Form, { translate: false })` and `serializeFormSchema(Form, { translate: false })` do the same. Errors and finish texts are still translated. For other wording per customer there is also the [scope of the translator](https://moost.org/moost/i18n-templates#per-tenant-wording).

## Server rendering

When a server renders your page, that render collects the texts which your API sent. The browser starts without them: it would show English first and change a moment later. So hand them over, with the state that you send anyway:

::: vue

```ts
// src/entry-server.ts
import { getAsServedTexts } from "@atscript/vue-form";
import { renderToString } from "vue/server-renderer";
import { createApp } from "./app";

export async function render() {
  const { app } = createApp();
  // One object per render: it collects the texts of this one.
  const ssrContext = {};
  const html = await renderToString(app, ssrContext);
  const state = { asTexts: getAsServedTexts(ssrContext) };
  // It goes into a <script>: no text may close that.
  return { html, state: JSON.stringify(state).replace(/</g, "\\u003c") };
}
```

```ts
// src/entry-client.ts
import { type AsServedTexts, provideAsServedTexts } from "@atscript/vue-form";
import { createApp } from "./app";

declare global {
  interface Window {
    __SSR_STATE__: { asTexts?: AsServedTexts };
  }
}

const { app } = createApp();
provideAsServedTexts(app, window.__SSR_STATE__.asTexts);
app.mount("#app");
```

`provideAsLocale` starts with these texts. A render without `provideAsLocale` collects nothing.

:::

::: react

```tsx
// src/entry-server.tsx
import { AsLocaleProvider, getAsServedTexts } from "@atscript/react-form";
import { renderToString } from "react-dom/server";
import { Routes } from "./routes";

export function render(locale: string) {
  // One object per render: it collects the texts of this one.
  const ssrContext = {};
  const html = renderToString(
    <AsLocaleProvider locale={locale} ssrContext={ssrContext}>
      <Routes />
    </AsLocaleProvider>,
  );
  const state = { locale, asTexts: getAsServedTexts(ssrContext) };
  // It goes into a <script>: no text may close that.
  return { html, state: JSON.stringify(state).replace(/</g, "\\u003c") };
}
```

```tsx
// src/entry-client.tsx
import { AsLocaleProvider, type AsServedTexts } from "@atscript/react-form";
import { hydrateRoot } from "react-dom/client";
import { Routes } from "./routes";

declare global {
  interface Window {
    __SSR_STATE__: { locale: string; asTexts?: AsServedTexts };
  }
}

const { locale, asTexts } = window.__SSR_STATE__;
hydrateRoot(
  document.getElementById("app")!,
  <AsLocaleProvider locale={locale} served={asTexts}>
    <Routes />
  </AsLocaleProvider>,
);
```

The provider starts with these texts. A render without `ssrContext` collects nothing. [Next.js](./nextjs) has no place for this object and needs none.

:::

::: warning Escape `<` in the state
A text may contain `</script>`. The `replace` above keeps it from ending the script.
:::

Texts that came while the server was rendering show translated at once. Those that came later show in English first, on both sides, and change after the first request of the browser. Tables and pickers ask for nothing during a server render.

A server does not know the [country of the user](./i18n#country). When your locale is only a language, such as `de`, the page has the numbers and dates of that language at first, and those of the country right after it has loaded. A locale with a country, such as `de-CH`, is the same on both sides.

Each render has its own texts, so users with different languages do not get each other's. Never call [`setUiLocale`](./i18n#in-your-own-components) on a server.

## Next steps

- [Language & Translations](./i18n) and [Texts of Your Types](./i18n-types): the part of the browser
- [Texts in Expressions](/forms/dynamic-fields#texts-in-the-users-language)
- [Finish Screens](/workflows/finish-screens)
