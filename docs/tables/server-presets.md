---
description: The endpoint that stores saved views - its table and controller, who may publish a view for others, limits, and what the server refuses.
---

# Saved Views on the Server

[Saved views](/tables/presets) and the [settings of the user](/tables/app-prefs) need one endpoint on your server.
`@atscript/moost-ui-presets` has it ready: a model for the table and a controller with the rules of who may read and
change what. You tell it who is signed in.

This page goes on from the server of [A Server for Tables and Forms](/guide/server), in Moost with Atscript DB.

## 1. Add the table

```bash
npm install @atscript/moost-ui-presets
```

```ts
// src/server/db.ts
import { createAdapter } from "@atscript/db-sqlite";
import { AsPresetEntry } from "@atscript/moost-ui-presets";
import { Order } from "../order.as";

export const db = createAdapter("./shop.db");
export const orders = db.getTable(Order);
export const presets = db.getTable(AsPresetEntry); // [!code highlight]
```

## 2. Write the controller {#extending-the-controller}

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
    return user.id;
  }

  protected override async canPublishPresets() {
    return (await currentUser())?.role === "admin";
  }

  protected override async getUserLabel() {
    return (await currentUser())?.name;
  }
}
```

`getCurrentUser()` is required. It returns the id of the user as a text.

::: danger Throw when nobody is signed in
An id such as `"undefined"` or `"guest"` works like a real user: all visitors without an account then share their
private views and settings.
:::

## 3. Register it

```ts
// src/server/main.ts
import { syncSchema } from "@atscript/db/sync";
import { AsPresetEntry } from "@atscript/moost-ui-presets";
import { MoostHttp } from "@moostjs/event-http";
import { Moost } from "moost";
import { Order } from "../order.as";
import { db } from "./db";
import { OrdersController } from "./orders.controller";
import { PresetsController } from "./presets.controller";

await syncSchema(db, [Order, AsPresetEntry], { logger: console });

const app = new Moost({ globalPrefix: "api" });
void app.adapter(new MoostHttp()).listen(3000);
app.registerControllers(OrdersController, PresetsController);
await app.init();
```

The endpoint is now at `/api/presets`, and its table in the database is `as_presets`. If you sync with a
[generated list of models](https://db.atscript.dev/sync/model-manifest), add `AsPresetEntry` to it: the list has only the
models of your own project.

One controller is enough for all tables, and for several apps: every record has the name of the app and the `tableKey`.
Give its address to the [`preset` option](/tables/presets#turn-them-on) of each table.

## Who may do what {#permission-model}

The server checks these rules, whatever the browser sends:

|                        | Own views and settings | Public views of others | Private views of others |
| ---------------------- | ---------------------- | ---------------------- | ----------------------- |
| read                   | yes                    | yes                    | `404`, not in lists     |
| change, rename, delete | yes                    | `404`                  | `404`                   |
| make public            | `canPublishPresets()`  | –                      | –                       |

- The owner comes from `getCurrentUser()`. An owner in the request is ignored in a new record, and refused in a change.
- The kind of a record, its app and its `tableKey` cannot be changed later.
- The ids that begin with `sys:`, `uc:` and `ac:` are refused in new views. The server makes the last two itself.
- The name of a public view is unique for the app and the table. Private views may have any name.

::: warning Every signed-in user can read every public view
The controller does not know who may open which table. So the names of public views, and the values in their filters, are
readable for everybody who can sign in: a view "Unpaid" with the filter `customerId = 7` tells that this customer owes
money. If some users should not know that, do not let others publish for that table.
:::

### Who may publish {#who-may-publish}

By default **everybody** may. `canPublishPresets(app, tableKey, user)` decides it for each table:

```ts fragment
protected override async canPublishPresets(app: string, tableKey: string) {
  return tableKey !== "payments" && (await currentUser())?.role === "admin";
}
```

It is asked when a view becomes public, not later. Somebody who loses the right keeps their public views, and can still
rename and change them. Delete them in the table `as_presets` if they should go.

`getUserLabel(user)` gives the name that others see next to a public view. Without it they see the id of the owner.

### Limit the number of views {#limit}

A user can have 10 views for each table. `maxPresetsPerUser` changes the number, and
`getMaxPresetsPerUser(app, tableKey, user)` returns one for each case:

```ts fragment
protected override async getMaxPresetsPerUser(app: string, tableKey: string) {
  const known = app === "shop" && ["orders", "customers"].includes(tableKey);
  return known ? 20 : 0;
}
```

Refuse names you do not know, as here: `tableKey` comes from the browser, and every new name has a limit of its own. The
limit keeps the menu short. It is no protection against abuse: requests that arrive at the same time can all pass it, the
settings do not count, and a view has no maximum size. Against that, limit the requests of a user and the size of a body.

## Answers {#answers}

The routes are those of every [table controller](https://db.atscript.dev/http/routes), with these differences:

- `GET /capabilities?app=shop&tableKey=orders` is new. It answers `{ canPublish, presetLimit, userId }`, so that the menu
  can hide what this user may not do.
- A list needs `app`, and `tableKey` too, except for `type=appConf`.
- `PUT`, and `POST` or `PATCH` with a list, are refused.

| Status | `code`                                 | When                                                        |
| ------ | -------------------------------------- | ----------------------------------------------------------- |
| `400`  | `missing_scope`                        | `app` or `tableKey` is missing                              |
| `400`  | `reserved_id`                          | an id that begins with `sys:`, `uc:` or `ac:`               |
| `400`  | `invalid_type`                         | `type` is not `preset`, `userConf` or `appConf`             |
| `400`  | `type_immutable`, `identity_immutable` | a change of the kind, or of the app, the table or the owner |
| `400`  | `missing_id`                           | a change without an id                                      |
| `403`  | `publish_forbidden`                    | `canPublishPresets()` said no                               |
| `404`  | `preset_not_found`                     | there is no such view, or it belongs to somebody else       |
| `405`  | `action_unsupported`                   | `PUT`, or several records at once                           |
| `409`  | `public_name_conflict`                 | another public view has this name                           |
| `409`  | `CONFLICT`                             | the same, when two were saved at the same moment            |
| `409`  | `preset_limit_reached`                 | too many views. `limit` and `count` are in the answer       |

When the endpoint answers `401`, `403` or `404` to the list, the menu of views is hidden, without a message. So if it
does not appear, look at the requests of the page.

## The table

One table holds three kinds of records. `type` says which:

| `type`     | One for each        | Holds                                           |
| ---------- | ------------------- | ----------------------------------------------- |
| `preset`   | saved view          | its name and [content](/tables/presets#aspects) |
| `userConf` | user, app and table | the default view and the favorites              |
| `appConf`  | user and app        | the [settings of the user](/tables/app-prefs)   |

The controller fills `label`, `userLabel`, `publicLabel`, `aspects` and `updatedAt`. All fields are in the
[reference](/api/moost-ui-presets#schema-aspresetentry). When you delete a user, delete the records with this `user` too:
the package does not know about it.

## Next steps

- [Saved Views](/tables/presets): turn them on in a table
- [Fields Hidden by Role](/tables/hidden-fields): a public view that names a field some users may not see
- [Permissions](https://db.atscript.dev/http/permissions): the rules for the tables themselves
