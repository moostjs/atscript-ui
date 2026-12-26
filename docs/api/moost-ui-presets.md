---
description: The controller and the table for saved views and settings of the user - methods to override, routes and their rules, all fields with their limits.
outline: [2, 3]
---

# @atscript/moost-ui-presets

The endpoint for [saved views](/tables/presets) and the [settings of the user](/tables/app-prefs), for a [Moost](https://moost.org/moost/what) server with [Atscript DB](https://db.atscript.dev/http/setup): a controller and its table. How to set it up, with the complete code, is in [Saved Views on the Server](/tables/server-presets).

```bash
npm install @atscript/moost-ui-presets
```

```ts fragment
import { AsPresetEntry, AsPresetsController } from "@atscript/moost-ui-presets";
```

## The controller

### `AsPresetsController` {#aspresetscontroller}

```typescript
import type { AsDbController } from "@atscript/moost-db";

abstract class AsPresetsController<
  T extends TAtscriptAnnotatedType = typeof AsPresetEntry,
> extends AsDbController<T> {
  protected abstract getCurrentUser(): Promise<string>;
  protected canPublishPresets(app: string, tableKey: string, user: string): Promise<boolean>;
  protected getUserLabel(user: string): Promise<string | undefined>;
  protected getMaxPresetsPerUser(app: string, tableKey: string, user: string): Promise<number>;
  protected maxPresetsPerUser: number;
  // … the methods of AsDbController that hold its rules
}
```

Extend it, with `@TableController(table, "presets")` above your class.

| Member                 | Default             | Meaning                                                                                                                                      |
| ---------------------- | ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `getCurrentUser`       | required            | The id of the user, as a text. [Throw when nobody is signed in](/tables/server-presets#extending-the-controller)                             |
| `canPublishPresets`    | everybody may       | Whether the user may [make a view public](/tables/server-presets#who-may-publish). Asked when a view becomes public, and for `/capabilities` |
| `getUserLabel`         | none                | The name that others see next to a public view. Written into the record with every write                                                     |
| `maxPresetsPerUser`    | `10`                | How many views a user can have for one app and table                                                                                         |
| `getMaxPresetsPerUser` | `maxPresetsPerUser` | The same [for each case](/tables/server-presets#limit). Views that are there already stay when the limit goes down                           |

::: warning `onWrite`, `onRemove`, `transformFilter` and `transformOne` hold the rules
If your class overrides one of these [hooks](https://db.atscript.dev/http/customization#all-hooks), call `super`. Otherwise users read and change the records of others.
:::

## Routes {#routes}

Those of every [table controller](https://db.atscript.dev/http/routes), with these rules. "Own" means: `getCurrentUser()` returns the `user` of the record. A record that the user may not see or change answers `404`, like one that does not exist.

| Request                              | Rule                                                                                                                                                                                                   |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `GET /capabilities?app=…&tableKey=…` | Answers `{ canPublish, presetLimit, userId }` for the current user (`PresetCapabilities`)                                                                                                              |
| `GET /query`, `GET /pages`           | Own records and public views. The filter must have one value for `app` and one for `tableKey`, on the top level or in an `$and`. With `type=appConf`, `app` is enough. Otherwise `400 missing_scope`   |
| `GET /one/:id`                       | An own record or a public view                                                                                                                                                                         |
| `POST`, one record                   | The server sets `user`, `userLabel`, `label`, `publicLabel`, `aspects` and `updatedAt`, whatever was sent. For a `userConf` and an `appConf` it sets the `id` too, so a second one is a `409 CONFLICT` |
| `PATCH`, one record                  | Only an own one. `data` is merged on its first level: a new `label` leaves the `content` as it is. `type`, `app`, `tableKey` and `user` cannot change                                                  |
| `DELETE /:id`                        | Only an own one                                                                                                                                                                                        |
| `PUT`; `POST` or `PATCH` with a list | `405 action_unsupported`                                                                                                                                                                               |

A `userConf` whose `defaultPresetId` is a view that the user cannot read is saved without it, and without an error.

All codes, with what to do, are in [Messages & Error Codes](/api/errors#presets). `AsPresetsErrorCode` is the type of a code, `PresetLimitReachedBody` the body of `preset_limit_reached`.

## The table {#schema-aspresetentry}

### `AsPresetEntry` {#aspresetentry}

The model of the table `as_presets`. Give it to `db.getTable()` and to the schema sync.

| Field                    | Type                                  | Length | Meaning                                                                                                                   |
| ------------------------ | ------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------- |
| `id`                     | `string`                              | 3–256  | The key. A UUID for a view, unless one is sent                                                                            |
| `type`                   | `"preset" \| "userConf" \| "appConf"` |        | A saved view, the default view and favorites of a user for a table, or the settings of a user for an app                  |
| `app`                    | `string`                              | 1–128  | The app                                                                                                                   |
| `tableKey`               | `string?`                             | 1–64   | The table. Required, but for an `appConf`, which has none                                                                 |
| `user`                   | `string`                              | 1–128  | The id of the owner                                                                                                       |
| `userLabel`              | `string?`                             | 1–128  | The name of the owner, from `getUserLabel()`                                                                              |
| `public`                 | `boolean?`                            |        | Others can read the view. Only for a `preset`                                                                             |
| `label`                  | `string?`                             | 1–128  | A copy of `data.label`                                                                                                    |
| `publicLabel`            | `string?`                             | 1–128  | The same for a public view, else `null`. A unique index over `app`, `tableKey` and `publicLabel` keeps public names apart |
| `aspects`                | `PresetAspect[]?`                     |        | Which parts the view holds: the keys of `data.content`                                                                    |
| `data`                   | by `type`, see below                  |        | The content, as JSON                                                                                                      |
| `createdAt`, `updatedAt` | `number`                              |        | Milliseconds. `updatedAt` is set at every update, also at those of your own code                                          |

Only another **public** view of the same app and table takes a name. Private views can share names.

What `data` holds. Only the `label` is required. In brackets: the allowed length, or the values:

| Kind of record | Fields                                                                                                                                                                                                                                       | Type in TypeScript |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------ |
| `preset`       | `label` (1–128), `content` with `columns`, `filters`, `filterOps`, `sorters`, `itemsPerPage`, `grouping` (up to 16 levels and 128 totals)                                                                                                    | `PresetData`       |
| `userConf`     | `defaultPresetId`, `favPresetIds`                                                                                                                                                                                                            | `UserConfData`     |
| `appConf`      | `appearance` (`"system"`, `"light"`, `"dark"`), `language` (2–5), `timezone` (3–64), `density` (`"compact"`, `"cozy"`, `"comfortable"`), `dateFormat` (`"iso"`, `"us"`, `"eu"`), `firstDayOfWeek` (`0`, `1`, `6`), `customJson` (up to 1024) | `AppConfData`      |

Anything else answers `400` with the [codes of the validator](https://atscript.dev/packages/typescript/validation-reference#error-codes). A `content` has no maximum size of its own: lower the [limit for a body](https://moost.org/webapp/security), 10 MB by default, if that is too much.

## From `@atscript/ui-table` {#re-exports}

These are exports of [`@atscript/ui-table`](/api/ui-table-presets), so that a server needs no second import.

| Export                                                                                                                                                                                                                 | What it is                                                                           |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `userConfId(user, app, tableKey)`, `appConfId(user, app)`                                                                                                                                                              | The ids of a `userConf` and an `appConf`: `uc:ann:shop:orders`, `ac:ann:shop`        |
| `SYSTEM_PRESET_PREFIX`, `USER_CONF_PREFIX`, `APP_CONF_PREFIX`, `RESERVED_ID_PREFIXES`                                                                                                                                  | `"sys:"`, `"uc:"`, `"ac:"`, and the three as a list. No new view can have such an id |
| `PRESET_ASPECTS`                                                                                                                                                                                                       | The six parts of a view as a list                                                    |
| `AsPresetEntryData`, `PresetData`, `PresetSnapshotWire`, `UserConfData`, `AppConfData`, `PresetAspect`, `PresetCapabilities`, `AsPresetsErrorCode`, `PresetLimitReachedBody`, `FilterCondition`, `FilterConditionType` | Types                                                                                |
