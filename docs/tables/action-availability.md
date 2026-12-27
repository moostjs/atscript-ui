---
description: Which actions a table shows for which row and user, how a disabled button says why, what counts for several selected rows, and how the actions of a table work on a view.
---

# Who May Do What

An order that is shipped cannot be shipped again, and only some users may cancel one. Both rules stand on your server. The table asks for them with the rows, and shows each button enabled, disabled with a reason, or not at all.

## An action in a row {#per-row-action-availability}

For the column of the actions, the table asks the server which actions each row allows:

| The rule on the server                                                                              | In the row                      |
| --------------------------------------------------------------------------------------------------- | ------------------------------- |
| allows it                                                                                           | the button works                |
| refuses with a text: `disabled: perRow((order) => order.status === "shipped" && "Already shipped")` | disabled, and the text says why |
| refuses with `true`                                                                                 | no button                       |
| this user may not run it at all                                                                     | no button                       |

The rule also needs `requiredFields: ["status"]`, the fields that it reads. Without them the action is not listed. How to write rules is in [Allow an Action by the State of a Row](https://db.atscript.dev/http/action-rules), and who may run which action in [Which Actions a Row Allows](https://db.atscript.dev/http/action-availability).

Give a text for something that the user can change or should understand ("Not paid yet"), and `true` for an action that makes no sense for this row.

::: warning A reason is public
The text reaches the browser of everybody who may see the row, as you wrote it. Put nothing into it that this user may not know.
:::

::: warning Without the column, the buttons know nothing
The table only asks while `rowActionsColumn` is set and has something to show. Without the column, or with `"merge-select"` in a table with checkboxes, `<AsTableActions>` shows every action enabled for every row. The server still refuses what is not allowed.
:::

"Delete" of [`rowDelete`](./actions#delete) follows no rule of a row, only whether the user may delete at all.

## How a disabled button behaves {#disabled-with-a-reason}

It is pale and never runs. In a menu with several actions, the reason stands below the name:

::: picture
![The open menu of a shipped order. "Ship" is pale, with "Already shipped" below it. "Print the invoice" and "Send a reminder" are not.](/pictures/tables-reason.webp)

The menu of an order that is shipped already.

:::

If it is the only action, a click, a tap, Enter or Space on the button opens a small menu that says why. The reason is also the tooltip of the button, and a screen reader reads it with the name, "Ship, Already shipped".

A disabled action is never a link. In [a button of your own](./run-actions) look at `action.disabledReason`.

## Several rows {#several-rows}

With more than one row selected, `<AsTableActions>` shows the actions for several rows:

- An action works as soon as **one** of the selected rows allows it. What happens to the others is decided on the server: by default it refuses the whole request, with `onDisabledRows: "skip"` it [leaves them out](https://db.atscript.dev/http/action-rules#rows-batch-mode). Tell the user in [your listener](./actions#the-action-emit).
- If no row allows it, the button is disabled with up to three different reasons: "Already shipped; Not paid yet; On hold; +2 more". Without any reason it is not there.
- Only loaded rows count. For a selection from other pages, the server alone decides.

With [all matching rows](./select-all-matching) selected, other rules hold.

## What your page can change {#page}

[`rowActions`](./row-actions) hides or renames actions on one page. It can never bring back what the server has refused.

::: danger Hiding is not refusing
Every user can send the request of an action without your page. `rowActions`, `rowSelectable` and a missing column change what is shown. What must not happen has to be refused by the server: with a rule, or by [limiting who may run it](https://db.atscript.dev/http/action-access). In Aooth, [a role](https://aooth.moost.org/moost/db-actions) says who runs which action on which rows.
:::

An action that gets past the page is refused with `409`. `error.message` of the result is the reason. If the rule gave none, it is only `Action "ship" is disabled for this row`: one more point for a text.

## The rows of a view {#row-actions-on-a-view}

A list often comes from a view, for example orders with the name of the customer. Its controller can [offer the actions of the table](https://db.atscript.dev/http/view-actions) with `@DbActionsFrom`. In your page they are actions like any other: buttons, reasons, forms and all.

One thing to know: such an action needs the column of the view that has the key of the order. The table asks for it by itself, also when it is hidden. But with `selectionPersistence="persist"` a selected row may no longer be loaded. So let [`rowValueFn`](./selection#key) return this column, or leave it out, and the table finds the order again. Your listener gets the keys by the name in the view, `[{ orderNo: 7 }]`.

## Next steps

- [Actions](./actions)
- [Actions of One Screen](./row-actions)
- [Limit the Rows of an Action](https://db.atscript.dev/http/action-access): the part that protects
