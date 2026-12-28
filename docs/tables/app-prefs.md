---
description: Store language, time zone, theme and other settings of a user on the server, and use them in the cells of your tables.
---

# Settings of the User

Language, time zone, dark or light: such settings belong to a user, not to a table. `useAppPrefs` reads and writes them.
They are stored by the [endpoint for saved views](/tables/server-presets), one record for each user and app, so that they
are there on every device.

::: vue

```vue
<!-- src/UserSettings.vue -->
<script setup lang="ts">
import { ref } from "vue";
import { provideAsLocale } from "@atscript/vue-form";
import { provideCellLocale, useAppPrefs } from "@atscript/vue-table";

const { prefs, save } = useAppPrefs({ url: "/api/presets" });

provideAsLocale(() => prefs.value.language);
provideCellLocale(() => ({ timeZone: prefs.value.timezone }));

const failed = ref(false);
async function setLanguage(event: Event) {
  failed.value = false;
  try {
    await save({ language: (event.target as HTMLSelectElement).value });
  } catch {
    failed.value = true; // the old language is back
  }
}
</script>

<template>
  <label>
    Language
    <select :value="prefs.language ?? 'en'" @change="setLanguage">
      <option value="en">English</option>
      <option value="de">Deutsch</option>
    </select>
  </label>
  <p v-if="failed" role="alert">The language is not saved.</p>
  <slot />
</template>
```

Put your forms and tables into the slot of this component. The name of the app comes from
[`AS_PRESETS_APP`](/tables/presets#turn-them-on), or from the option `app`.

:::

::: react

```tsx
// src/UserSettings.tsx
import { useState, type ReactNode } from "react";
import { AsLocaleProvider } from "@atscript/react-form";
import { AsCellLocaleProvider, useAppPrefs } from "@atscript/react-table";

export function UserSettings({ children }: { children: ReactNode }) {
  const { prefs, save } = useAppPrefs({ url: "/api/presets" });
  const [failed, setFailed] = useState(false);

  async function setLanguage(language: string) {
    setFailed(false);
    try {
      await save({ language });
    } catch {
      setFailed(true); // the old language is back
    }
  }
  return (
    <AsLocaleProvider locale={prefs.language}>
      <AsCellLocaleProvider timeZone={prefs.timezone}>
        <label>
          Language{" "}
          <select
            value={prefs.language ?? "en"}
            onChange={(event) => void setLanguage(event.target.value)}
          >
            <option value="en">English</option>
            <option value="de">Deutsch</option>
          </select>
        </label>
        {failed && <p role="alert">The language is not saved.</p>}
        {children}
      </AsCellLocaleProvider>
    </AsLocaleProvider>
  );
}
```

Put it around your forms and tables. The name of the app comes from
[`AsPresetsAppProvider`](/tables/presets#turn-them-on), or from the option `app`.

:::

Now numbers and dates follow the choice, [as they are written in the country of the user](/guide/i18n#country). To
translate the words of the interface too, see [Languages](/guide/i18n).

## The settings

| Name             | Values                                                |
| ---------------- | ----------------------------------------------------- |
| `language`       | a language tag of at most 5 characters: `en`, `de-CH` |
| `timezone`       | a time zone: `Europe/Berlin`                          |
| `appearance`     | `system`, `light`, `dark`                             |
| `density`        | `compact`, `cozy`, `comfortable`                      |
| `dateFormat`     | `iso`, `us`, `eu`                                     |
| `firstDayOfWeek` | `0` Sunday, `1` Monday, `6` Saturday                  |
| `customJson`     | a text of yours, at most 1024 characters              |

**Nothing happens by itself.** The package stores them, and your app uses them: `language` and `timezone` as
above, `appearance` for your theme ([dark mode](https://vunor.atscript.dev/guide/dark-mode#follow-the-system-or-a-switch)), `firstDayOfWeek` for [filters like "this week"](/tables/date-filters#time-zone). There,
`weekStart` counts Sunday as `7`: pass `prefs.firstDayOfWeek === 0 ? 7 : prefs.firstDayOfWeek`.

`save()` changes only the settings you pass. The page shows the new value at once. When the server refuses, the old one
comes back and `save()` rejects. All components with the same app and `url` share the settings and one request. When the
server answers `401`, `403` or `404`, `available` is `false`: hide the controls then.

If a server renders your page, `prefs` is `{}` there, and in the browser until the page is hydrated. The stored settings
follow at once. So give each setting a default, as `prefs.language ?? "en"` above.

## On a shared computer {#privacy}

The last settings stay in the `localStorage` of the browser, so that the next visit starts with them and not with the
defaults. They are kept for each app, **not for each user**: somebody else who signs in has the settings of the last user
until the server has answered, or for good when it cannot be reached. Call `reset()` when a user signs out:

::: vue

```ts
import { useAppPrefs } from "@atscript/vue-table";

const { reset } = useAppPrefs({ url: "/api/presets" });

async function signOut() {
  await fetch("/api/sign-out", { method: "POST" });
  reset();
}
```

:::

::: react

```tsx
import { useAppPrefs } from "@atscript/react-table";

export function SignOut() {
  const { reset } = useAppPrefs({ url: "/api/presets" });
  async function signOut() {
    await fetch("/api/sign-out", { method: "POST" });
    reset();
  }
  return <button onClick={() => void signOut()}>Sign out</button>;
}
```

:::

With the option `cache: false` nothing is stored in the browser. The first component that uses the settings decides it for
all. So keep nothing in `customJson` that others may not read, unless you turn the storage off.

## Next steps

- [Built-in Cells](/tables/cells#cell-locale): what follows the language and the time zone
- [Saved Views on the Server](/tables/server-presets): the endpoint
