---
outline: deep
---

# Edit forms with optimistic concurrency

When a row can be edited from more than one place at the same time, a naive
"load, edit, save" flow is unsafe: whoever saves second silently overwrites
the first writer's changes. Atscript-ui integrates with `@atscript/db`'s
optimistic concurrency control (OCC) so this surfaces as a clear UX prompt
instead of a silent data loss.

The whole flow is three pieces:

1. Your `.as` schema opts the table into OCC.
2. Your form passes `mode: "edit"` and `meta.versionColumn` to `createFormDef`
   so server-managed fields don't render as editable inputs.
3. Your submit handler catches `VersionMismatchError` from
   `@atscript/db-client` and shows the user a friendly "row changed,
   reload" message.

## 1. Opt the table into OCC

Annotate one `number.int` field with `@db.column.version`:

```atscript
@db.table 'products'
export interface ProductsTable {
    @meta.id
    @db.default.increment
    id: number

    @meta.label 'Name'
    name: string

    /// other fields…

    @meta.label 'Version'
    @db.column.version
    version: number.int
}
```

The SQL adapter auto-creates the column with `NOT NULL DEFAULT 0` on schema
sync, so existing rows backfill to version `0` automatically — no migration
script needed. Every successful update increments it.

Your `/meta` response now carries:

```json
{
  "versionColumn": "version",
  "fields": { "id": {}, "name": {}, "version": {} }
}
```

The version field still appears in `meta.fields` like any other column — the
server doesn't add a hidden/readonly flag. Hiding it is the UI's job, which
is exactly what `createFormDef`'s opt is for.

`versionColumn` is the logical **field** name, so a version field renamed
with `@db.column` needs nothing extra — see
[`MetaResponse.versionColumn`](/api/ui#metaresponse).

## 2. Hide the version field from the form

Pass `meta.versionColumn` to `createFormDef`, with `mode: "edit"`:

```ts
import { createFormDef, deserializeServedType } from "@atscript/ui";

const meta = await client.meta();
const formDef = createFormDef(deserializeServedType(meta.type), {
  mode: "edit",
  versionColumn: meta.versionColumn,
  metaFields: meta.fields,
});
```

`mode: "edit"` makes `@db.onUpdate.now` / `.inc` fields (e.g.
`number.timestamp.updated`) read-only and keeps them out of the update: the
server sets them on every update and ignores a sent value. So it does a
`@db.writable.create` field, which an update never writes (see
[A form per write mode](/api/ui#a-form-per-write-mode)). It also makes an
optional field the user empties hold its empty value (`""`, `null` or
`false`; the default business mode) instead of `undefined`, so a whole-record
update clears it too — see [Emptied inputs](/forms/validation#emptied-inputs).
A `@db.column.derived`, `@db.compute` or `@db.compute.host` field needs no
option — it renders read-only and is never sent. `metaFields` does the same
for every field `/meta` marks `readOnly` that the form never writes, such as a
[writable view](https://db.atscript.dev/http/writable-views)'s join columns:
read-only, never required, never validated, never sent. A `@meta.readonly`
of your own model stays a value the form validates and sends. See
[`createFormDef`](/api/ui#createformdef-type-opts).
`deserializeServedType` deserializes like
`deserializeAnnotatedType` and also marks a `/meta` type the server already
translated, so the form does not translate it a second time — see
[Types compiled into the client](/guide/i18n#types-compiled-into-the-client).

The form has no input for the version then. Its value is still in the row the
form holds, so it is sent with the update — which is how the server knows
what the user has seen.

`createTableDef` does the same thing on the table side: the version
column never appears in column-picker dialogs, filter dialogs, or sort
dialogs — nothing to configure.

## 3. Handle the 409 on submit

`@atscript/db-client` exports `VersionMismatchError` (a subclass of
`ClientError`). When the server detects a stale write, the client
auto-throws this typed marker with a `currentVersion` accessor:

```ts
import { VersionMismatchError } from "@atscript/db-client";

async function onSubmit(data: unknown) {
  try {
    await client.update(data as never);
    showToast("Saved");
  } catch (e) {
    if (e instanceof VersionMismatchError) {
      showError(
        `Row changed since you opened the form (current version: ` +
          `${e.currentVersion}). Reload the page to continue.`,
      );
    } else {
      showError((e as Error).message); // also when the server did not answer
    }
  }
}
```

The simplest UX is the one shown here: tell the user the row changed and
let them reload. More sophisticated flows (auto-refresh + diff prompt,
retry with re-applied user edits) are possible but easy to get wrong —
pick the plain "reload" path unless you have a specific reason to do
more.

## Putting it together

An edit page loads the row and `/meta`, makes the form def, and looks for
`VersionMismatchError` when it saves:

::: vue

```vue
<script setup lang="ts">
import { ref, shallowRef, watch } from "vue";
import { AsForm, createDefaultTypes } from "@atscript/vue-form";
import { createFormDef, deserializeServedType, type FormDef } from "@atscript/ui";
import { VersionMismatchError, Client } from "@atscript/db-client";

const props = defineProps<{ url: string; id: string | number }>();

const client = new Client(props.url);
const types = createDefaultTypes();
const formDef = shallowRef<FormDef | null>(null);
const record = ref<Record<string, unknown> | null>(null);
const error = ref<string | null>(null);

async function load() {
  const meta = await client.meta();
  formDef.value = createFormDef(deserializeServedType(meta.type), {
    mode: "edit",
    versionColumn: meta.versionColumn,
    metaFields: meta.fields,
  });
  record.value = (await client.one(props.id as never)) as Record<string, unknown>;
}
watch(() => [props.url, props.id], load, { immediate: true });

async function onSubmit(data: unknown) {
  try {
    await client.update(data as never);
  } catch (e) {
    if (e instanceof VersionMismatchError) {
      error.value =
        `Row changed since you opened the form ` +
        `(current version: ${e.currentVersion}). Reload to continue.`;
    } else {
      error.value = (e as Error).message; // also when the server did not answer
    }
  }
}
</script>

<template>
  <p v-if="error" class="scope-error">{{ error }}</p>
  <AsForm
    v-if="formDef && record"
    :def="formDef"
    :form-data="{ value: record }"
    :types="types"
    @submit="onSubmit"
  />
</template>
```

:::

::: react

```tsx
import { Client, VersionMismatchError } from "@atscript/db-client";
import { AsForm, createDefaultTypes } from "@atscript/react-form";
import { createFormDef, deserializeServedType, type FormDef } from "@atscript/ui";
import { useEffect, useState } from "react";

const types = createDefaultTypes();

interface Loaded {
  def: FormDef;
  formData: { value: unknown };
}

async function load(client: Client, id: string | number): Promise<Loaded> {
  const [meta, row] = await Promise.all([client.meta(), client.one(id as never)]);
  return {
    def: createFormDef(deserializeServedType(meta.type), {
      mode: "edit",
      versionColumn: meta.versionColumn,
      metaFields: meta.fields,
    }),
    formData: { value: row },
  };
}

/** Render it with `key={id}`: another record is another form. */
export function EditPage({ url, id }: { url: string; id: string | number }) {
  const [client] = useState(() => new Client(url));
  const [loaded, setLoaded] = useState<Loaded>();
  const [error, setError] = useState<string>();

  useEffect(() => {
    let current = true;
    void load(client, id).then((next) => current && setLoaded(next));
    return () => {
      current = false;
    };
  }, [client, id]);

  async function save(data: unknown) {
    try {
      await client.update(data as never);
    } catch (reason) {
      setError(
        reason instanceof VersionMismatchError
          ? `Row changed since you opened the form ` +
              `(current version: ${reason.currentVersion}). Reload to continue.`
          : (reason as Error).message, // also when the server did not answer
      );
    }
  }

  return (
    <>
      {error && <p role="alert">{error}</p>}
      {loaded && (
        <AsForm def={loaded.def} formData={loaded.formData} types={types} onSubmit={save} />
      )}
    </>
  );
}
```

:::

The page is done after the save: it still holds the version it loaded, so a
second save from it is answered as a mismatch. For a form that stays open, turn
on [change tracking](/forms/change-tracking#after-a-successful-save-rebase),
which sends only the changes, takes in the new version and keeps what the user
types during the save.

## Related

- atscript-db's optimistic concurrency reference — the database-side
  mechanics (`$cas`, version column, schema sync, adapter notes).
- [Tables: Config Dialog](/tables/config-dialog) — confirms version
  columns never appear in column/filter/sort dialogs.
- [API: `@atscript/ui` core](/api/ui) — `MetaResponse.versionColumn`,
  `TableDef.versionColumn`, `createFormDef(type, opts)` signatures.
