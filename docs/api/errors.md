---
description: Look up a message or a code of Atscript UI - answers of the server, codes of the validation, messages in the console - with the reason and what to do.
outline: [2, 3]
---

# Messages & Error Codes

Search this page for the text you see. `…` stands for a value of your app, so search for the words around it. Messages that say by themselves what to do are not listed.

## Answers of the server {#http}

An answer that refuses something is JSON like this one:

```json
{
  "statusCode": 409,
  "error": "Conflict",
  "message": "Public preset \"Open orders\" already exists",
  "code": "public_name_conflict"
}
```

Decide by the `code`: a `message` can be translated.

### Saved views and settings of the user {#presets}

From the controller of [`@atscript/moost-ui-presets`](/api/moost-ui-presets). The rules are in [Saved Views on the Server](/tables/server-presets#permission-model).

| Code                       | Why                                                                                      | What to do                                                                                                                          |
| -------------------------- | ---------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `400 missing_scope`        | A list without `app` or `tableKey` in the filter, or a new record without them           | Name both, each with one value. In an `$or` they do not count. For `type=appConf`, `app` is enough                                  |
| `400 missing_id`           | A change without the `id` of the record                                                  | Send it in the body                                                                                                                 |
| `400 invalid_type`         | A new record without `type`, or with another one                                         | Send `"preset"`, `"userConf"` or `"appConf"`                                                                                        |
| `400 type_immutable`       | A change of the `type`                                                                   | Make a new record                                                                                                                   |
| `400 identity_immutable`   | A change of the `user`, the `app` or the `tableKey`                                      | Leave them out of a change. For another table, make a new record                                                                    |
| `400 reserved_id`          | An id that begins with `sys:`, `uc:` or `ac:` in a new view, or a change of a `sys:` one | Leave the id out, and the server makes one. A [view of your app](/tables/presets#what-a-system-preset-owns) is changed in your code |
| `403 publish_forbidden`    | `canPublishPresets()` said no                                                            | Save the view as a private one, or [let the user publish](/tables/server-presets#who-may-publish)                                   |
| `404 preset_not_found`     | No such record, **or it belongs to somebody else**                                       | Users change only their own. To change a view of somebody else, save a copy                                                         |
| `405 action_unsupported`   | `PUT`, or several records at once                                                        | Send one record with `POST` or `PATCH`                                                                                              |
| `409 public_name_conflict` | Another public view of this table has the name                                           | Take another name, or keep the view private                                                                                         |
| `409 CONFLICT`             | The same, when two users saved at the same moment. Or a second `userConf` or `appConf`   | Take another name. Change the record that is there with `PATCH`                                                                     |
| `409 preset_limit_reached` | The user has as many views as [the limit](/tables/server-presets#limit) allows           | Delete one, or raise the limit. The body has `limit` and `count`                                                                    |
| `404` without a code       | The address is wrong, often by a slash at the end: `/api/presets/`                       | Remove the slash, or register the controller                                                                                        |

When the list of views gets a `401`, `403` or `404`, the menu of views hides without a message.

### Workflows {#workflows}

These codes come from Moost: all of them are in [Restrict a trigger](https://moost.org/wf/access). What they mean for the page:

| Code                    | Why                                                                                           | What to do                                                                                                                                               |
| ----------------------- | --------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `410 WF_EXPIRED`        | The run has expired, is finished, or its token was used already                               | `<AsWfForm>` offers to start over. See [Expired runs](/workflows/start-and-expire#expired-runs), also for the false alarm after a request without answer |
| `410 WF_INVALID_TOKEN`  | The token is none of this endpoint: a damaged link, or another secret on the server           | The same. After a restart of the server: keep the [secret](/workflows/state-persistence) the same                                                        |
| `400 WF_MISSING`        | A request without a token and without a name. With a cookie: another tab has finished the run | The page offers to start over. If it comes with the first request, compare `tokenName` and `wfidName` with the endpoint                                  |
| `403 WF_FORBIDDEN`      | The workflow is not in `allow` of the endpoint                                                | Add it, with the [`globalPrefix`](/workflows/server-authoring#the-name-of-a-workflow) of the app                                                         |
| `404 WF_NOT_FOUND`      | No workflow has this name                                                                     | The name is the prefix of the controller and the id of `@Workflow`, with the same `globalPrefix`                                                         |
| `500 WF_UNKNOWN_OUTLET` | A step uses an outlet that the endpoint does not have                                         | Add it to [`outlets`](/workflows/server-authoring#the-endpoint)                                                                                          |

These texts show at the form, or in place of it:

| Message                                                                     | Why                                                                                                                                | What to do                                                                                                            |
| --------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `Action "…" is not supported`                                               | The form of the step does not declare this action                                                                                  | Compare the id with [the type](/workflows/actions#declare-an-action). In `@WfAction(Form)` name the form of this step |
| `Action "…" is not supported in a row of a list or in a variant of a union` | The server could not tell which row is meant                                                                                       | Declare the action in the form itself or in an object                                                                 |
| `Action "…" requires no data but this step expects input`                   | An action without data, and the step has `@WfInput()` alone                                                                        | Write `@WfInput({ pass: true }) input?: Form`. See [Read it in the step](/workflows/actions#read-it-in-the-step)      |
| `Action "…" requires no data; input not allowed here`                       | Data came with an action that is declared without                                                                                  | Declare it with `@wf.action.withData`, or send the name only: `dispatchAction()` does what is declared                |
| `Action "…" expects input`                                                  | An action with data came without                                                                                                   | Send it with `dispatchAction()`, not with `action()`                                                                  |
| `Unexpected response format`                                                | The answer is no form and no end: often a wrong `path`, or an endpoint without `createAsHttpOutlet()` or `handleAsOutletRequest()` | Compare the endpoint with [the example](/workflows/server-authoring#the-endpoint)                                     |

### Tables, forms and actions {#db}

These come from Atscript DB: see [its errors](https://db.atscript.dev/http/errors). Four of them have a part in the interface:

| Code                     | What the interface does                                                                                                                                                                                                                |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `409 TARGET_CHANGED`     | An action on [all matching rows](/tables/select-all-matching#running-actions-on-it), and their number has changed since the user confirmed it. The built-in buttons ask once more. With `actions.invoke()`, pass `confirmTargetChange` |
| `400 TARGET_TOO_LARGE`   | More rows than `maxRows` of the action. The action fails, and nothing was changed                                                                                                                                                      |
| `409 VERSION_MISMATCH`   | Somebody else has saved the record. [Load the newer row into the form](/forms/saving-edits#optimistic-concurrency-cas)                                                                                                                 |
| `400 FIELD_NOT_WRITABLE` | The form sends a field that this write may not set. Take a [patch](/forms/patch-rules) of the changes, or leave the field out of the form                                                                                              |

To show an error of a save at its field, see [Errors from the Server](/forms/errors).

## Validation codes {#validation}

Each error of a rule has a code, such as `REQUIRED`, `MIN_LENGTH` or `PATTERN`. They are the same in the browser and in the `errors` of a `400`. The list, with texts and parameters, is on [atscript.dev](https://atscript.dev/packages/typescript/validation-reference#error-codes). You need them to [translate the messages](/guide/i18n).

Two more:

| Code               | Meaning                                                                                                                              |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| `UI_FORM_VALIDATE` | A rule of [`@ui.form.validate`](/forms/validation#your-own-rule). The message is what the function returned. **In the browser only** |
| `UNION`            | "Value does not match any of the allowed types". The value fits no variant, often because a field that tells them apart is missing   |

## Messages in the console {#console}

Our messages begin with `[atscript-ui]`, which is left out below. Many come only while you develop, and not in the built app.

### Forms {#forms}

| Message                                                                                                   | Why                                                                                                                                              | What to do                                                                                                                                                      |
| --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `component "…" is not in the components map — rendering the type's component`                             | `@ui.form.component` or `@ui.table.component` has a name that `components` does not have                                                         | Add the component to [`components`](/forms/customization) under exactly this name                                                                               |
| `fieldOf: the form has no field "…", only …`                                                              | The path is wrong. Or the field is in an object that has a section of its own                                                                    | Take a path from the message. For a field in a section, use the `objectDef` of the section: [Fields by name](/forms/own-ui#fields-by-name)                      |
| `The @ui.form.fn.value of the field "…" threw.`                                                           | Your function met a value that is not there yet. The field starts empty                                                                          | Expect missing values: `data.pieces ?? 0`. See [When a function throws](/forms/dynamic-fields#when-a-function-throws)                                           |
| `The @… of the field "…" threw.`                                                                          | The same in another function of a type, such as `@ui.form.fn.label`. The field keeps its last answer                                             | The same                                                                                                                                                        |
| `The dictionary at … has more than 200 values for a dropdown: the field shows the search picker instead.` | The table of a `'select'` or `'radio'` has grown                                                                                                 | Remove the type from the field, or [show only a part of the table](/forms/reference-bindings#show-only-a-part-of-the-table)                                     |
| `rebase() got something that is no …`                                                                     | `rebase` was handed on as a callback, and got the answer of the request. **It took all data as saved, with what the user typed during the save** | Pass the copy from before the request, or call it without: `.then(() => form.rebase())`. See [After a save](/forms/saving-edits#after-a-successful-save-rebase) |
| `rebaseOnto() got something that is no …`                                                                 | It got no record, for example `undefined` from a row that is gone. It did nothing                                                                | Check the row first. See [Bring in a newer row](/forms/saving-edits#folding-in-fresh-server-data-rebaseonto)                                                    |
| `The UI translator threw for "…" (logged once)`                                                           | The function that you gave for translations threw. The text shows in English                                                                     | Let it return `undefined` for an id it does not know: [Name the locale](/guide/i18n#provideaslocale-getter-translate)                                           |
| `failed to evaluate a password policy`                                                                    | The `rule` of a policy is no function, or it threw. The rule counts as not met                                                                   | Correct the text of the rule: [`<AsPasswordRules>`](/forms/aooth-components#aspasswordrules)                                                                    |
| `AsQrCode: qrcode peer dependency is not installed`                                                       | `<AsQrCode>` needs one more package                                                                                                              | `npm install qrcode`                                                                                                                                            |

::: vue

| Message                                                          | Why                                                                                                                                        | What to do                                                                                                                                             |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `… must be used inside an AsForm component`                      | A composable for fields was called outside of a form. Also in the component that renders `<AsForm>` itself: only those below it are inside | Move it into a component below `<AsForm>`. For a page that draws the form itself, call `useAsForm()` first: [A Form in Your Own Layout](/forms/own-ui) |
| `useAsFormPatch(): change tracking is not enabled on this form.` | The form around has no `track-changes`                                                                                                     | [Turn it on](/forms/change-tracking#opt-in)                                                                                                            |

:::

::: react

| Message                                                                      | Why                                                                                                                                | What to do                                                                                                                                                       |
| ---------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `… works inside <AsForm> or <AsFormRoot> only.`                              | A hook for fields was called outside of a form. Also in the component that renders the form itself: only those below it are inside | Move it into a component below the form, or use the [handle](/forms/form-control#programmatic-control)                                                           |
| `… needs the position of the field "…", and is at "…".`                      | A component calls `useAsField()` and, for example, `useAsArray()` of the same field                                                | Pass the `position` of the first to the second: [Your Own Array, Union or Tuple](/forms/own-structures)                                                          |
| `` `formData` is another object at every render ``, the same for `` `def` `` | The form is made while rendering. It starts over each time, and **what was typed is lost**                                         | Make it once, with `useAsFormDef()`: [What Stays the Same](/guide/react-renders)                                                                                 |
| `` `errors` is another object at every render ``                             | An error comes back that the user has dealt with                                                                                   | Keep the answer of the server in `useState`                                                                                                                      |
| `` `translate` of <AsLocaleProvider> is another function at every render ``  | Every text is read again each time                                                                                                 | Make it outside of the component, or with `useCallback`                                                                                                          |
| `The form's data is frozen, as state of Redux or Immer is`                   | A form edits its data in place                                                                                                     | `useAsFormDef(type, { data })` makes a copy                                                                                                                      |
| `` `useAsFormDef` got other data while the form had edits. ``                | The record was loaded again during an edit. **The edits are gone**                                                                 | For the same record call `form.rebaseOnto()`, for another one give the component a `key`: [With a query library](/forms/saving-edits#a-row-from-a-query-library) |
| `One form is on the page twice`                                              | One handle of `useAsForm()` is in two `<AsForm>`s                                                                                  | Call `useAsForm()` once for each                                                                                                                                 |
| `submit() of a form that is not on the page`                                 | The handle is in no `<AsForm>` now. **The data went out without the rules of the fields**                                          | Render the form with `form={form}`, or submit while it is there                                                                                                  |
| `` `value` of the field "…" is not there ``                                  | `useAsField()` of an object or a list does not follow the value, as the fields inside render on their own                          | `useAsField(field, { followValue: true })`                                                                                                                       |
| `The text of a password input is in the HTML of the page`                    | `useAsTextInput()` does not know that the input is a secret one                                                                    | Give it the props of the field as the third argument: [Numbers, dates and secrets](/forms/custom-components#text-inputs)                                         |
| `A component renders again and again, for each of its own renders`           | It passes in something new at every render, and reads what comes of it. "Maximum update depth exceeded" follows                    | [When a component renders without end](/guide/react-errors#when-a-component-renders-without-end)                                                                 |

:::

### Tables {#tables}

| Message                                                                                   | Why                                                                                                                                                  | What to do                                                                                                                                |
| ----------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `URL filter left out (…): …`                                                              | A part of the address cannot be read (`syntax`) or used. **The table shows more rows than the link meant**                                           | Correct the link, or tell the user: [Parts that are left out](/tables/url-links#unsupported-filter)                                       |
| `Filter left out (…): …`                                                                  | `uniqueryFilterToFieldFilters()` of [`@atscript/ui-table`](/api/ui-table#uniqueryfiltertofieldfilters) got a condition that no filter input can hold | See [Conditions No Field Can Hold](/tables/custom-conditions)                                                                             |
| `Left out fields this table cannot use (…): …`                                            | A saved view or a link names a field that is gone, or that this user may not see                                                                     | Tell the user with [a listener](/tables/hidden-fields#the-report). The message then stops                                                 |
| `Query leaves out fields this table cannot use: …`                                        | Your page set a filter or a sorting on such a field                                                                                                  | Correct the name, or leave it out for this user: [Filters of your page](/tables/hidden-fields#forcefilters-and-forcesorters)              |
| `useTableUrlQuery: "…" is in preserveKeys, so the table's own "…" filter is kept private` | A key of your page has the name of a column. The filter works, but is not in the address                                                             | Give the key another name, or the table a `prefix`: [Other Keys in the Address](/tables/url-keys)                                         |
| `useTableUrlQuery: mode "push" needs router.push.`                                        | `mode: "push"` with a router object that has only `replace`                                                                                          | Give it `push` too: [Steps for the Back button](/tables/url-state#push)                                                                   |
| `Unknown time zone "…"; using the local zone.`                                            | `timeZone` is no name that the browser knows                                                                                                         | Take a name such as `"Europe/Berlin"`, no offset and no abbreviation: [The day of the user](/tables/date-filters#time-zone)               |
| `` `…` of a table threw for a row. ``                                                     | `rowClass`, `rowSelectable` or another function for a row threw. That row has no answer                                                              | [A function that throws](/tables/customization#a-row-function-that-throws)                                                                |
| `A dialog of the table could not be loaded.`                                              | The network, or a new version of your app is online without the old files                                                                            | [A dialog that does not open](/tables/refresh#dialog-code)                                                                                |
| `usePresets load failed:`, `useAppPrefs load failed:`                                     | The endpoint for views or settings answered with an error, which follows in the message. `401`, `403` and `404` are not reported                     | Look the code up [above](#presets)                                                                                                        |
| `presets feature not configured (preset.url missing)`                                     | A function of the views was called on a table without the option `preset`                                                                            | [Turn them on](/tables/presets#turn-them-on), or do not offer the button                                                                  |
| `Duplicate system-preset id "…"; keeping first.`                                          | Two entries of `systemPresets` have one id                                                                                                           | Give each its own: [Views of your app](/tables/presets#what-a-system-preset-owns)                                                         |
| `useAppPrefs("…", "…"): cache=… ignored — first caller registered cache=….`               | Two components use the settings, one with `cache: false`. The first one decides                                                                      | Pass the same in all. **If `cache: false` is there for privacy, it has no effect now**: [On a shared computer](/tables/app-prefs#privacy) |
| `exportRows() is already running on this handle.`                                         | A second export began before the first was done                                                                                                      | Disable the button while it runs: [Export](/tables/export)                                                                                |

These are the results of an action, without the prefix, for the user to see:

| Message                                                 | Why                                                | What to do                                                                                          |
| ------------------------------------------------------- | -------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `Refused to go to "…": it is a script, not an address.` | The link of the action is a `javascript:` address  | Find out who wrote it: a value from a user in a link is an attack. Send paths or `https:` addresses |
| `The action "…" has no link for this row.`              | `href()` of an action of your own returned nothing | Return an address, or [hide the action](/tables/row-actions) for this row                           |

::: vue

| Message                                                     | Why                                                                                                                           | What to do                                                                                                               |
| ----------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `useTableContext() called outside of <as-table-root>.`      | It was called outside of the table. Also in the component that renders `<AsTableRoot>` itself: only those below it are inside | Move it into a component inside, or take a [`ref`](/tables/state#from-outside)                                           |
| `useTableNavBridge() called outside of <as-table-root>.`    | The same                                                                                                                      | The same, or pass the state: `useTableNavBridge(state)`                                                                  |
| `<AsTableRoot> requires either :url or :rows (local mode).` | Neither is there at the first render                                                                                          | Render it with `v-if` once the address is known. For [your own rows](/tables/local-rows), pass an empty list first       |
| `<AsTableRoot>: … does nothing in a table with :rows.`      | Your own rows are not filtered by the table                                                                                   | Filter the array before: [What works, and what does not](/tables/local-rows#what-works-and-what-does-not)                |
| `<AsTableRoot>: :… changed after mount; it is read once`    | The new value has no effect. Also with "provided/removed" for a function                                                      | Give `<AsTableRoot>` another `:key`: [Options that can change later](/tables/state#which-options-follow-the-last-render) |
| `AS_PRESETS_APP not provided.`                              | Saved views and settings need the name of your app                                                                            | `app.provide(AS_PRESETS_APP, "shop")`: [Turn them on](/tables/presets#turn-them-on)                                      |

:::

::: react

| Message                                                                                         | Why                                                                                                                           | What to do                                                                                                              |
| ----------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `… works inside <AsTableRoot> only.`, `… works inside <AsTableRoot>, or with a table's handle.` | It was called outside of the table. Also in the component that renders `<AsTableRoot>` itself: only those below it are inside | Move it into a component inside, or use the handle of [`useTable()`](/tables/state#from-outside)                        |
| ``A table needs a `url`, or `rows` with `columns`.``                                            | Neither is there at the first render                                                                                          | Render it once the address is known. For [your own rows](/tables/local-rows), pass an empty list first                  |
| `` `…` does nothing in a table with `rows`. ``                                                  | Your own rows are not filtered by the table                                                                                   | Filter the array before: [What works, and what does not](/tables/local-rows#what-works-and-what-does-not)               |
| `` `…` changed after the table was made; it is read once. ``                                    | The new value has no effect                                                                                                   | Give `<AsTableRoot>` another `key`: [Options that can change later](/tables/state#which-options-follow-the-last-render) |
| `` `…` came after the table was made without one, and is not used. ``                           | The same for a function that was not there at the first render                                                                | Pass a function from the start                                                                                          |
| `` `…` has "…", which is no column of the table, or none its user may read. ``                  | A key of `cells` or `headers` is misspelled, or hidden for this user                                                          | Take a path from the message. For a hidden column nothing needs to be done                                              |
| `` `urlQuery` does nothing without `onUrlQueryChange`. ``                                       | The table reads the address, but cannot write it                                                                              | Pass both, as [`useTableUrlQuery()`](/tables/url-state#connect-the-router) returns them                                 |
| `One table is on the page twice`                                                                | One handle of `useTable()` is in two `<AsTableRoot>`s                                                                         | Call `useTable()` once for each                                                                                         |
| `Presets need the app's name`, `` `preset` needs the app's name ``                              | Saved views and settings need the name of your app                                                                            | `<AsPresetsAppProvider app="shop">` around the app: [Turn them on](/tables/presets#turn-them-on)                        |

:::

### Workflows in the browser {#workflows-in-the-browser}

| Message                                                                                        | Why                                                                                                                      | What to do                                                                                                                 |
| ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------- |
| ``useWfForm: URL contains ?…=… but no `initialToken` was passed and `tokenTransport` is "…".`` | The page was opened from a link, and nobody read the token. **It starts a new run in place of the one of the link**      | Pass `initialToken`, or set `tokenTransport: "query"`: [Open a run from a link](/workflows/reloads#open-a-run-from-a-link) |
| `useWfForm: onLinkUsed threw:`                                                                 | Your function threw, often because the router does not know the page. The run goes on, and the link stays in the address | See [Take the link out of the address](/workflows/reloads#the-address-of-the-page)                                         |
| `AsWfFinish: Refused to redirect to "…": it is a script, not an address.`                      | The target of the finish is a `javascript:` address                                                                      | Do not take [a target from the user](/workflows/finish-screens#routing)                                                    |
| ``AsWfFinish: `navigate` failed for "…"; the browser loads it.``                               | Your router threw. The browser loads the page instead                                                                    | For a page that the router does not know, send the full address                                                            |

::: vue

| Message                                                    | Why                                                                              | What to do                                                                                             |
| ---------------------------------------------------------- | -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `useWfForm: persistToken: the link token stays in the URL` | With Vue Router only your code can remove it. It stays in the history until then | Listen to `@link-used`: [Take the link out of the address](/workflows/reloads#the-address-of-the-page) |

:::

::: react

| Message                                                                                                   | Why                                                                                                              | What to do                                                                                        |
| --------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `… works inside <AsWfForm> or <AsWfRoot> only.`                                                           | A hook was called outside of the workflow. Also in the component that renders it: only those below it are inside | Move it into a component inside, or pass the handle of `useWfForm()`                              |
| `` `persistToken` keeps the token out of the address, but your router has the one of the link there. ``   | Only your code can remove it. It stays in the history until then                                                 | Pass `onLinkUsed`: [Take the link out of the address](/workflows/reloads#the-address-of-the-page) |
| `` `persistToken` saves the run under the path of the page, and the token of the link is in that path. `` | The page would not find the run again without the token                                                          | Pass a `persistTokenKey`                                                                          |

:::

## Messages of the server and the build {#server}

| Message                                                           | Why                                                                                                | What to do                                                                                                                                          |
| ----------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@WfInput(): no atscript type available on the parameter.`        | TypeScript has dropped the type of the parameter. The client gets a `500`                          | Import the form without `type`, write `input?: Form` and not `Form \| undefined`, and turn on [`emitDecoratorMetadata`](/guide/server#_2-configure) |
| `AsWfStore: @wf.store.fromContext field "…" expected … but got …` | A value of the context has another type than its column. The column stays empty                    | Correct the type of the column, or convert the value in the step: [Find a run](/workflows/store#find-a-run)                                         |
| `AsWfStore: findRow() must return the whole row, "…" is missing`  | Your `findRow()` selects some columns only                                                         | Leave out `$select`: [Several customers in one table](/workflows/store#several-customers-in-one-table)                                              |
| `Failed to fetch icon: … (HTTP …)`, `Error fetching icon …:`      | The build loads icons of Iconify from the network. The name does not exist, or there is no network | Check the name, and the network of the build server: [Icons](/styling/icons#own-preset)                                                             |
