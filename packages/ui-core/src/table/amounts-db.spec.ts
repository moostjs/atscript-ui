import type { Client } from "@atscript/db-client";
import { serializeMetaType } from "@atscript/db/meta";
import { createAdapter } from "@atscript/db-sqlite";
import { syncSchema } from "@atscript/db/sync";
import type { TAtscriptAnnotatedType } from "@atscript/typescript/utils";
import { createTableDef, getUiTexts } from "@atscript/ui";
import type { Uniquery } from "@uniqu/core";
import { expect, it } from "vitest";
import { nextTick, reactive } from "vue";
import { AmountRow, AmountUnversioned } from "../__tests__/fixtures/amounts.as";
import { root, texts } from "../__tests__/form-helpers";
import { createMockMeta, flushPromises, startTableState } from "../__tests__/table-helpers";
import { createAsFormDef } from "../form/create-as-form-def";
import { createForm } from "../form/create-form";
import { createFieldModel } from "../form/field-model";
import { createFilterField } from "./filter-field";
import { createTableExport } from "./table-export";

type Row = Record<string, unknown>;

const type = AmountRow as unknown as TAtscriptAnnotatedType;

async function store(model = AmountRow) {
  const space = createAdapter(":memory:");
  await syncSchema(space, [model], { force: true });
  return space.getTable(model);
}
type Store = Awaited<ReturnType<typeof store>>;

/** The form of a new row, or of the stored one. */
function formOf(row: Row, edit: boolean, model = type) {
  const { def } = createAsFormDef(model, undefined, { mode: edit ? "edit" : "create" });
  const data = reactive({ value: row }) as { value: Row };
  const form = createForm<{ value: Row }>(
    { def: () => def, formData: () => data, trackChanges: () => edit },
    { texts },
  );
  form.start();
  const put = async (path: string, value: unknown) => {
    const field = def.fields.find((f) => f.path === path)!;
    const model = createFieldModel(
      form.handle,
      root,
      { field },
      { id: path, level: 0, locale: () => "en-US", texts },
    );
    model.start();
    model.fixed.model.value = value;
    await nextTick();
    return model.fixed.model;
  };
  return { data, form, put };
}

/** The table over the stored rows, as a server answers. */
async function tableOf(rows: Store) {
  const flags = { sortable: true, filterable: true };
  const names = ["id", "currency", "total", "paid", "fee"];
  const def = createTableDef({
    type: serializeMetaType(type),
    fields: Object.fromEntries(names.map((name) => [name, flags])),
    primaryKeys: ["id"],
    preferredId: ["id"],
    crud: { query: [], pages: [], one: [] },
    versionColumn: "version",
    actions: [],
    relations: [],
    searchIndexes: [],
    searchable: false,
    vectorSearchable: false,
  });
  const queryFn = async (query: Uniquery, page: number, size: number) => {
    const { filter = {}, controls: { $sort } = {} } = query as { filter?: Row; controls?: Row };
    const controls = { $sort, $skip: (page - 1) * size, $limit: size };
    const { data, count } = await rows.findManyWithCount({ filter, controls } as never);
    return { data: data as unknown as Row[], count, page, itemsPerPage: size, pages: 1 };
  };
  const client = { meta: async () => createMockMeta(["id"]) } as unknown as Client;
  const { state } = startTableState({ def, queryFn, client });
  await flushPromises();
  return state;
}

it("an amount goes from the input to the database, the filter, the export and back", async () => {
  const rows = await store();
  const added = formOf({ currency: "EUR", version: 1 }, false);
  await added.put("total", "19.99");
  await added.put("paid", "90071992547409.93");
  const { total, paid, currency } = added.data.value;
  await rows.insertOne({ total, paid, currency } as never);
  await rows.insertOne({ total: 1998, paid: "1", currency: "EUR" } as never);
  await rows.insertOne({ total: 5000, paid: "1", currency: "JPY" } as never);
  const stored = (await rows.findOne({ filter: { id: 1 } } as never)) as unknown as Row;
  expect(stored).toMatchObject({ currency: "EUR", total: 1999, paid: "9007199254740993" });

  const state = await tableOf(rows);
  state.setFieldFilter("currency", [{ type: "eq", value: ["EUR"] }]);
  const env = { texts: getUiTexts() };
  const column = state.allColumns.value.find((c) => c.path === "total")!;
  const field = createFilterField(() => column, state, env);
  const stop = field.start();
  field.setSearch(">=19.99");
  expect(field.commitTyped()).toBe(true);
  state.query();
  await flushPromises();
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(state.results.value.map((row) => (row as Row).id)).toEqual([1]);
  const exported = await createTableExport(state).exportRows({ columns: ["total", "paid"] });
  expect(exported).toMatchObject({ csv: "Total,Currency,Paid\r\n19.99,EUR,90071992547409.93\r\n" });
  stop();

  // Another currency: the amount stays, the number follows. A second user saved before.
  const mine = formOf({ ...stored }, true);
  const theirs = formOf({ ...stored }, true);
  await theirs.put("total", "25");
  await rows.updateOne({ id: 1, ...(theirs.form.patch!.getPatch() as Row) } as never);
  await mine.put("currency", "JPY");
  expect(mine.form.patch!.getPatch()).toEqual({
    currency: "JPY",
    total: 19,
    paid: "90071992547409",
    $cas: { version: stored.version },
  });
  const save = () => rows.updateOne({ id: 1, ...(mine.form.patch!.getPatch() as Row) } as never);
  expect(await save()).toMatchObject({ matchedCount: 0 });

  // The amount somebody else saved, in the currency the user chose.
  const current = (await rows.findOne({ filter: { id: 1 } } as never)) as unknown as Row;
  expect(current).toMatchObject({ currency: "EUR", total: 2500 });
  mine.form.patch!.rebaseOnto({ value: current }, { conflict: "theirs" });
  await nextTick();
  expect(mine.data.value).toMatchObject({ currency: "JPY", total: 25 });
  expect(await save()).toMatchObject({ matchedCount: 1 });
  expect(await rows.findOne({ filter: { id: 1 } } as never)).toMatchObject({
    currency: "JPY",
    total: 25,
    paid: "90071992547409",
  });
});

// WHY: without a version column 25.00 € went in as `{ total: 2500 }`, beside the yen another user
// had stored: ¥2,500.
it("an amount stays in its currency when another user changed that, without a version column", async () => {
  const model = AmountUnversioned as unknown as TAtscriptAnnotatedType;
  const rows = await store(AmountUnversioned as unknown as typeof AmountRow);
  await rows.insertOne({ id: 1, currency: "EUR", total: 1999 } as never);
  const load = async () => (await rows.findOne({ filter: { id: 1 } } as never)) as unknown as Row;
  const mine = formOf(await load(), true, model);
  const theirs = formOf(await load(), true, model);
  const save = ({ form }: typeof mine) =>
    rows.updateOne({ id: 1, ...(form.patch!.getPatch() as Row) } as never);

  await theirs.put("currency", "JPY");
  await save(theirs);
  expect(await load()).toMatchObject({ id: 1, currency: "JPY", total: 19 });

  await mine.put("total", "25");
  expect(mine.form.patch!.changes.value.map((change) => change.path)).toEqual(["total"]);
  await save(mine);
  expect(await load()).toMatchObject({ id: 1, currency: "EUR", total: 2500 });
});

// WHY: 25 € went in as `{ price: "25" }` and 5 kg as `{ weight: 5 }`: ¥25 and 5 g.
it.each<[string, Row, Row, [path: string, typed: unknown], Row]>([
  [
    "a `decimal` amount in its currency",
    { currency: "EUR", price: "19.99" },
    { currency: "JPY" },
    ["price", "25.5"],
    { currency: "EUR", price: "25.5" },
  ],
  [
    "a number in its unit",
    { unit: "kg", weight: 2 },
    { unit: "g" },
    ["weight", 5],
    { unit: "kg", weight: 5 },
  ],
])("%s stays when another user changed that", async (_, stored, theirs, [path, typed], after) => {
  const rows = await store(AmountUnversioned as unknown as typeof AmountRow);
  await rows.insertOne({ id: 1, currency: "EUR", total: 0, ...stored } as never);
  const load = async () => (await rows.findOne({ filter: { id: 1 } } as never)) as unknown as Row;
  const mine = formOf(await load(), true, AmountUnversioned as unknown as TAtscriptAnnotatedType);
  await rows.updateOne({ id: 1, ...theirs } as never);
  await mine.put(path, typed);
  expect(mine.form.patch!.changes.value.map((change) => change.path)).toEqual([path]);
  await rows.updateOne({ id: 1, ...(mine.form.patch!.getPatch() as Row) } as never);
  expect(await load()).toMatchObject(after);
});
