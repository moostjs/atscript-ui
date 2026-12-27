---
description: Save an open form without losing what the user types meanwhile, bring in the stored row afterwards, and handle an order that somebody else has changed at the same time.
---

# Save and Conflicts

A form that stays open after a save has two problems. The user may type while the request runs, and somebody else may have changed the same order. Two calls handle both: `rebase()` after your own save, and `rebaseOnto()` for a newer row.

This page explains the order of the calls. [An Edit Page from Start to End](./canonical-example) has them in a complete component, with the messages for the user. The form needs [change tracking](./change-tracking).

## After a save {#after-a-successful-save-rebase}

::: vue

```ts fragment
import { deepClone } from "@atscript/ui";

let saving = false;

async function save() {
  if (saving) return; // one save at a time
  const patch = form.value!.getPatch<PatchOf<typeof Order>>();
  if (Object.keys(patch).length === 0) return; // nothing to save
  const sent = deepClone(formData); // 1. a copy, before the request
  saving = true;
  try {
    await client.update({ id: props.id, ...patch });
    form.value!.rebase(sent); // 2. this is stored now
    const fresh = await client.one(props.id);
    if (fresh) form.value!.rebaseOnto({ value: fresh }); // 3. the stored row
  } finally {
    saving = false;
  }
}
```

:::

::: react

```tsx fragment
const saving = useRef(false);

async function save() {
  if (saving.current) return; // one save at a time
  const patch = form.getPatch<PatchOf<typeof Order>>();
  if (Object.keys(patch).length === 0) return; // nothing to save
  const sent = form.getState().data; // 1. the data, before the request
  saving.current = true;
  try {
    await client.update({ id, ...patch });
    form.rebase(sent); // 2. this is stored now
    const fresh = await client.one(id);
    if (fresh) form.rebaseOnto(fresh); // 3. the stored row
  } finally {
    saving.current = false;
  }
}
```

:::

::: picture

```sequence
User | Form | Server
Form: 1. copies its data
Form -> Server: the changes
User -> Form: types on
Server -> Form: saved
Form: 2. counts the copy as stored
Form -> Server: asks for the order
Server -> Form: the stored row
Form: 3. takes over the row
```

1. **The copy** is what this request sends. The user can type on.
2. **`rebase(sent)`** says that the copy is stored. What was typed since stays in the form, counts as changed, and goes out with the next save.
3. **`rebaseOnto(fresh)`** brings in what the server has set: the new version, times, a trimmed text. The answer to a save does not have them.

:::

- **`isDirty` can still be `true` after step 2:** do not tell the user then that all is saved. What was typed during the request also counts as changed if it is back at the value from before the save.
- **Without a version and without fields that the server sets**, you can leave step 3 out. With [rows of a related table](./nested-objects#related-rows) you need it, and load them here too: new rows get their keys this way.

**When the save fails**, neither call runs. All changes stay in the form, and the next patch has them again.

::: danger Keep the copy and the order of the calls
- `rebase()` **without the copy** takes everything in the form as stored, also what was typed during the request. It is never sent, and step 3 replaces it with the old text. Use it only when nothing can be typed, as with [`loading`](./form-control#lock-the-form).
- Without step 2, step 3 takes a value that was typed back for an untouched one, and overwrites it.
- Two saves at once can lose changes too. So the example refuses the second one, and what was typed keeps the form changed for the next save.
:::

::: vue

The copy is that of the container `formData`, not the data that `@submit` gives you: that one is [normalized](./validation#normalized-before-validation) and has no fields of the server. Write `.then(() => form.rebase())` and not `.then(form.rebase)`, which would pass the answer of the request.

:::

::: react

The copy is `form.getState().data`, not the data that `onSubmit` gives you: that one is [normalized](./validation#normalized-before-validation) and has no fields of the server. Write `.then(() => form.rebase())` and not `.then(form.rebase)`, which would pass the answer of the request.

:::

**Give each order a form of its own**, with a `key` of its id. Otherwise the answer to a save of order 1 can arrive when the form shows order 2 already.

## Bring in a newer row {#folding-in-fresh-server-data-rebaseonto}

`rebaseOnto()` takes a row that was read just now, and keeps the changes of the user on top:

::: vue

```ts fragment
const fresh = await client.one(props.id);
if (!fresh) return tell("Somebody has deleted this order.");
const { conflicts } = form.value!.rebaseOnto({ value: fresh });
if (conflicts.length > 0) tell(`Changed by both of you: ${conflicts.join(", ")}`);
```

The row goes in as `{ value: fresh }`. A bare row, or none, changes nothing, and during development the console says so.

:::

::: react

```ts fragment
const fresh = await client.one(id);
if (!fresh) return tell("Somebody has deleted this order.");
const { conflicts } = form.rebaseOnto(fresh);
if (conflicts.length > 0) tell(`Changed by both of you: ${conflicts.join(", ")}`);
```

Without a row nothing changes, and during development the console says so.

:::

| Field                                            | Then holds                                    |
| ------------------------------------------------ | --------------------------------------------- |
| not changed by the user                          | the value of the new row                      |
| changed by the user only                         | the value of the user                         |
| changed by both, to the same value               | this value; it is no change any more          |
| changed by both, to different values: a conflict | the value of the user, or that of the new row |

`conflicts` has the paths of the last kind, such as `note` or `shipTo.city`. The user wins, unless you write `rebaseOnto(…, { conflict: "theirs" })`: then the new row wins, and `conflicts` still names what the user has lost. So show the list in both cases.

- **An amount in [cents](./locale#cents) that the user has changed** stays the amount that was typed, also when the new row has another currency: €25.00 becomes ¥25.
- **A list is one field.** When both have changed the lines of an order, one of the two lists wins as a whole. Ask the user to compare them.
- An object that the user has removed stays removed. It is a conflict when somebody else has changed something in it.
- The new values are validated at once.
- Without change tracking, the call does nothing.

## Notice a second user {#optimistic-concurrency-cas}

The patch alone does not tell you that somebody else was faster. A version in the model does:

```atscript
@db.table 'orders'
export interface Order {
    @meta.id
    id: number

    @meta.label 'Note'
    note?: string

    @db.column.version // [!code highlight]
    version: number
}
```

The patch then has the version that was loaded:

```js
{ note: "Ring twice", $cas: { version: 3 } }
```

If the row has another version by now, the server saves nothing and answers `409`. The client throws a `VersionMismatchError`:

```ts fragment
import { VersionMismatchError } from "@atscript/db-client";

try {
  await client.update({ id, ...patch });
} catch (error) {
  if (!(error instanceof VersionMismatchError)) throw error;
  await takeOver(); // read the row, rebaseOnto(), tell the user
}
```

After `rebaseOnto()` the next patch has the new version, so the next save goes through, and **replaces the fields in conflict**. So never send it by itself: show the user what has happened, and let them press Save again.

::: warning When there is no check
The patch has no version, and the last save wins, when

- the row was loaded without its version, for example from an endpoint of your own;
- you call `getPatch({ cas: false })`.

The server saves such a patch. To insist on a version, [refuse a change without it](https://db.atscript.dev/http/concurrency#occ-over-http).

Without a version, a save of an order that somebody has deleted is no error either: `update()` returns `matchedCount: 0`. Look at it before you call `rebase()`, or the form says "saved" and the text is lost. With a version the client throws a `ClientError` with the status `404`.
:::

If your store gives out [versions as a text](https://db.atscript.dev/api/version-tokens), the patch has that text. Only a patch that changes nothing but related rows has none.

How the server counts, and what to do in your own endpoints: [Save Without Overwriting Others](https://db.atscript.dev/http/concurrency). A page for a table with a simpler rule, "load again", is in [Edit Forms and Concurrent Changes](/tables/edit-form-occ).

## No answer {#no-answer}

When the connection breaks, nobody knows whether the order was saved. The changes are still in the form. With a version, saving again is safe: if the first save got through, the second one is refused, and `rebaseOnto()` finds that both rows are the same.

:::: react

## With a query library {#a-row-from-a-query-library}

[TanStack Query](https://tanstack.com/query/latest/docs/framework/react/guides/window-focus-refetching), [SWR](https://swr.vercel.app/docs/revalidation) and others read the order again by themselves, for example when the window gets the focus. Give the form the first row as `data`, and each later one to `rebaseOnto()`:

```tsx fragment
function OrderForm({ order }: { order: Order }) {
  const [first] = useState(order);
  const { def, formData } = useAsFormDef(Order, { data: first, mode: "edit" });
  const form = useAsForm({ def, formData, trackChanges: true, onSubmit: save });

  // not useEffect: the form would compute values from the old row first
  useLayoutEffect(() => {
    form.rebaseOnto(order); // the changes of the user stay on top
  }, [form, order]);

  async function save() {
    const patch = form.getPatch<PatchOf<typeof Order>>();
    const sent = form.getState().data;
    await client.update({ id: order.id, ...patch });
    form.rebase(sent); // before the order is read again
    await queryClient.invalidateQueries({ queryKey: ["orders", order.id] });
  }

  return <AsForm form={form} types={types} />;
}
```

Render it with `key={order.id}`. Keep one save at a time here too.

::: warning Do not pass each new row as `data`
On a form with changes it replaces them. The next patch then has the old version, and is refused.
:::

::::

## Next steps

- [Keep Unfinished Work](./keep-unfinished): close the form, and go on another day.
- [What the Patch Holds](./patch-rules): what goes out for lists, objects and secrets.
- [Errors from the Server](./errors): a save that is refused for another reason.
- [Submit, Reset and Load from Code](./form-control): lock the form, submit it from a button elsewhere.
