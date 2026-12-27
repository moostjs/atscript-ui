# The endpoint for saved views

`npm install @atscript/moost-ui-presets`: a model and a controller with the rules of who reads and changes what. For a Moost server with Atscript DB, here that of [server.md](../../atscript-ui/references/server.md). One controller serves all tables and the [settings of the user](presets.md#settings-of-the-user).

```ts
// src/server/presets.controller.ts
import { TableController } from "@atscript/moost-db";
import { AsPresetsController } from "@atscript/moost-ui-presets";
import { HttpError } from "@moostjs/event-http";
import { currentUser } from "./auth"; // your own: reads the session or the token
import { presets } from "./db";

@TableController(presets, "presets")
export class PresetsController extends AsPresetsController {
  protected async getCurrentUser() {
    const user = await currentUser();
    if (!user) throw new HttpError(401, "Please sign in");
    return user.id; // a text
  }

  // by default everybody may make a view public
  protected override async canPublishPresets(app: string, tableKey: string) {
    return tableKey !== "payments" && (await currentUser())?.role === "admin";
  }

  // shown next to a public view; without it others see the id
  protected override async getUserLabel() {
    return (await currentUser())?.name;
  }

  // 10 by default; `tableKey` comes from the browser, so refuse names you do not know
  protected override async getMaxPresetsPerUser(app: string, tableKey: string) {
    return app === "shop" && ["orders", "customers"].includes(tableKey) ? 20 : 0;
  }
}
```

Three more lines in the files you have:

```ts fragment
// db.ts; AsPresetEntry comes from "@atscript/moost-ui-presets"
export const presets = db.getTable(AsPresetEntry);
// main.ts: its table in the database is `as_presets`
await syncSchema(db, [Order, AsPresetEntry]); // every table of the database: a missing one is deleted
app.registerControllers(OrdersController, PresetsController);
```

- **Throw when nobody is signed in.** An id such as `"guest"` works like a real user: all visitors would share their private views.
- **Every signed-in user can read every public view**, with its name and the values in its filters. Where that tells too much, do not let others publish for that table.
- The right to publish is asked when a view becomes public, not later: who loses it keeps the public views.
- An override of `onWrite`, `onRemove`, `transformFilter` or `transformOne` has to call `super`: they hold the rules.
- The limit is no protection against abuse. Limit the requests of a user and the size of a body in front of the server.
- When you delete a user, delete the records with this `user`.

| Request                                        |                                                                                                                                                                    |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `GET /capabilities?app=…&tableKey=…`           | `{ canPublish, presetLimit, userId, aspects }`; `aspects`: the parts of a view that this server stores. An own answer keeps them, else views come without `charts` |
| `GET /query`, `/pages`                         | own records and public views. The filter needs one `app` and one `tableKey` (`type=appConf`: only `app`), else `400 missing_scope`                                 |
| `POST`, `PATCH` with one record, `DELETE /:id` | own ones only. `type`, `app`, `tableKey`, `user` cannot change                                                                                                     |
| `PUT`, lists                                   | `405 action_unsupported`                                                                                                                                           |

Refusals have a `code`: `403 publish_forbidden`, `409 public_name_conflict`, `409 preset_limit_reached`, `400 reserved_id` (ids with `sys:`, `uc:`, `ac:`), `404 preset_not_found` (also for a record of somebody else).

A script or a test uses `PresetsClient` of `@atscript/ui-table`: `new PresetsClient({ url, app, tableKey })` with `list()`, `savePresetAs(name, { sorters: […] })`, `deletePreset(id)`.
