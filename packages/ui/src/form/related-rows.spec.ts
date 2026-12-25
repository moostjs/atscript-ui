import { syncSchema } from "@atscript/db/sync";
import { serializeMetaType } from "@atscript/db/meta";
import { createAdapter } from "@atscript/db-sqlite";
import type { TAtscriptAnnotatedType } from "@atscript/typescript/utils";
import { beforeEach, describe, expect, it } from "vitest";
import {
  RrCustomer,
  RrInvoice,
  RrLine,
  RrOrder,
  RrOrderTag,
  RrPart,
  RrRemark,
  RrShelf,
  RrTag,
} from "../__tests__/fixtures/related-rows.as";
import { applyFormChanges } from "./apply";
import { createFormDef } from "./create-form-def";
import { deserializeServedType } from "../i18n/model-texts";
import type { FormObjectFieldDef } from "./types";
import { buildFormDiff } from "./diff";
import { buildFormRebase, type FormRebaseOptions } from "./rebase";

type Row = Record<string, unknown>;

const wrap = (value: Row) => ({ value });
const order = createFormDef(RrOrder as TAtscriptAnnotatedType, { mode: "edit" });
const shelf = createFormDef(RrShelf as TAtscriptAnnotatedType, { mode: "edit" });

const patch = (before: Row, after: Row, def = order) =>
  buildFormDiff(def, wrap(before), wrap(after), { cas: false }).patch;

describe("the foreign key of a related row", () => {
  it.each([
    ["compiled", RrInvoice as TAtscriptAnnotatedType],
    ["served", deserializeServedType(serializeMetaType(RrInvoice))],
  ])("%s: by its alias, else by the table it points to", (_, type) => {
    const keys = createFormDef(type).fields.flatMap(
      ({ path, keyPaths }: Partial<FormObjectFieldDef>) => (keyPaths ? [[path, keyPaths]] : []),
    );
    expect(keys).toEqual([
      ["receiver", ["receiverId"]],
      ["payer", ["payerId"]],
      ["order", ["orderId"]],
      ["slot", ["shelfId", "slotPlace"]],
    ]);
  });
});

const jar = { id: 1, orderId: 5, product: "Jar", qty: 1, rev: 0 };
const lid = { id: 2, orderId: 5, product: "Lid", rev: 0 };

describe("buildFormDiff — a list of related rows", () => {
  // WHY: `{ $replace: [new row] }` made the server delete every stored row the form had not loaded.
  it.each([["absent", undefined] as const, ["null", null] as const])(
    "%s in the baseline is not loaded: rows are only added",
    (_, lines) => {
      const before = { id: 5, lines, tags: lines, remarks: lines };
      expect(patch(before, { ...before, lines: [{ product: "Jar" }] })).toStrictEqual({
        lines: { $insert: [{ product: "Jar" }] },
      });
      expect(patch(before, { ...before, tags: [{ slug: "a", sku: "A" }] })).toStrictEqual({
        tags: { $insert: [{ slug: "a", sku: "A" }] },
      });
      expect(patch(before, { ...before, remarks: [{ text: "x" }] })).toStrictEqual({
        remarks: { $insert: [{ text: "x" }] },
      });
      expect(buildFormDiff(order, wrap(before), wrap({ ...before, lines: [] })).changes).toEqual(
        [],
      );
    },
  );

  // WHY: a new row has no key yet; the whole list went out as `$replace`, and with it the
  // deletion of what others had added.
  it("added, changed and removed rows are named one by one, by the primary key", () => {
    const after = { id: 5, lines: [{ product: "Pot" }, { ...jar, qty: 2 }] };
    expect(patch({ id: 5, lines: [jar, lid] }, after)).toStrictEqual({
      lines: {
        $update: [{ id: 1, qty: 2 }],
        $insert: [{ product: "Pot" }],
        $remove: [{ id: 2 }],
      },
    });
  });

  it("another order of the rows is no change", () => {
    const r = buildFormDiff(
      order,
      wrap({ id: 5, lines: [jar, lid] }),
      wrap({ id: 5, lines: [lid, jar] }),
    );
    expect(r).toStrictEqual({ isDirty: false, changes: [], patch: {} });
  });

  it("a row with a key the baseline does not have is added", () => {
    expect(patch({ id: 5, lines: [jar] }, { id: 5, lines: [jar, { ...lid }] })).toStrictEqual({
      lines: { $insert: [lid] },
    });
  });

  it("a cleared field goes out as null, and every field by the rules of its own table", () => {
    const before = {
      ...jar,
      pack: { kind: "box", size: "s" },
      ship: { street: "Main", city: "Oslo" },
      secret: "s3",
      meta: { code: "a" },
      code: "a",
    };
    const after = {
      ...before,
      qty: undefined,
      pack: { kind: "bag", size: "s" }, // replaced as a whole
      ship: { street: "Main", city: undefined }, // merged by the server
      secret: undefined, // write-only, emptied: the stored one stays
      code: "zzz", // derived
      rev: 9, // the version of the row
    };
    expect(patch({ id: 5, lines: [before] }, { id: 5, lines: [after] })).toStrictEqual({
      lines: {
        $update: [{ id: 1, qty: null, pack: { kind: "bag", size: "s" }, ship: { city: null } }],
      },
    });
  });

  it("only its version, a derived or an emptied write-only field: no change", () => {
    const before = { ...jar, secret: "s3", code: "a" };
    const after = { ...jar, secret: undefined, code: "b", rev: 4 };
    expect(patch({ id: 5, lines: [before] }, { id: 5, lines: [after] })).toStrictEqual({});
  });

  it("rows below a row go out as operators too; a new row takes no empty list", () => {
    const parts = [
      { id: 7, lineId: 1, name: "cap" },
      { id: 8, lineId: 1, name: "seal" },
    ];
    const before = { id: 5, lines: [{ ...jar, parts }, lid] };
    const after = {
      id: 5,
      lines: [
        { ...jar, parts: [{ ...parts[0], name: "cork" }, { name: "ring" }] },
        { ...lid, parts: [{ name: "rim" }] }, // its parts were not loaded
        { product: "Pot", parts: [] },
      ],
    };
    expect(patch(before, after)).toStrictEqual({
      lines: {
        $update: [
          {
            id: 1,
            parts: {
              $update: [{ id: 7, name: "cork" }],
              $insert: [{ name: "ring" }],
              $remove: [{ id: 8 }],
            },
          },
          { id: 2, parts: { $insert: [{ name: "rim" }] } },
        ],
        $insert: [{ product: "Pot" }],
      },
    });
  });

  it("a row is named by all fields of its key, and by the @expect.array.key the validator asks for", () => {
    const a = { shelfId: 1, place: "a", holds: "x" };
    const b = { shelfId: 1, place: "b", holds: "y" };
    const slots = [{ ...a, holds: "z" }];
    expect(patch({ id: 1, slots: [a, b] }, { id: 1, slots }, shelf)).toStrictEqual({
      slots: {
        $update: [{ shelfId: 1, place: "a", holds: "z" }],
        $remove: [{ shelfId: 1, place: "b" }],
      },
    });
    const red = { slug: "red", sku: "R", name: "Red" };
    const blue = { slug: "blue", sku: "B" };
    const tags = [{ ...red, name: "Rot" }];
    expect(patch({ id: 5, tags: [red, blue] }, { id: 5, tags })).toStrictEqual({
      tags: {
        $update: [{ slug: "red", sku: "R", name: "Rot" }],
        $remove: [{ slug: "blue", sku: "B" }],
      },
    });
  });

  it("a table without a primary key: $insert while rows are only added, else $replace", () => {
    const [a, b, c] = [{ text: "a" }, { text: "b" }, { text: "c" }];
    const remarks = (after: Row[]) => patch({ id: 5, remarks: [a, b] }, { id: 5, remarks: after });
    expect(remarks([a, b, c])).toStrictEqual({ remarks: { $insert: [c] } });
    expect(remarks([b, a])).toStrictEqual({});
    expect(remarks([a, a, b])).toStrictEqual({ remarks: { $insert: [a] } });
    expect(remarks([a, c])).toStrictEqual({ remarks: { $replace: [a, c] } });
    expect(remarks([a])).toStrictEqual({ remarks: { $replace: [a] } });
  });

  // WHY: right after a save without reading the record again, the rows added have no key. Sent
  // as `$replace` they deleted what others had added.
  it("a changed row whose key is not known is named without it, never $replace", () => {
    const r = patch(
      { id: 5, lines: [jar, { product: "Pot" }] },
      { id: 5, lines: [jar, { product: "Pan" }] },
    );
    expect(r).toEqual({ lines: { $update: [{ product: "Pan" }] } });
  });

  it("related rows only: $cas is sent along", () => {
    const r = buildFormDiff(
      order,
      wrap({ id: 5, version: 3 }),
      wrap({ id: 5, version: 3, lines: [{ product: "Jar" }] }),
    );
    expect(r.patch).toStrictEqual({
      lines: { $insert: [{ product: "Jar" }] },
      $cas: { version: 3 },
    });
  });
});

describe("buildFormDiff — one related row (@db.rel.to)", () => {
  const ann = { id: 9, name: "Ann", phone: "1", address: { street: "Main" }, rev: 2 };

  // WHY: the whole object went out: with it the row's version, which the db refuses, and an
  // emptied field was kept, as the db changes only the fields it is sent.
  it("its changed fields, with the key of the row that was loaded", () => {
    const customer = { ...ann, name: "Anna", phone: undefined };
    expect(patch({ id: 5, customer: ann }, { id: 5, customer })).toStrictEqual({
      customer: { id: 9, name: "Anna", phone: null },
    });
  });

  // WHY: the db writes the object to the row the order points to, so the name typed for a
  // customer the form did not show overwrote the name of an existing one.
  it.each([undefined, null])(
    "typed in while none was loaded (%s): a key the db refuses",
    (customer) => {
      expect(patch({ id: 5, customer }, { id: 5, customer: { name: "Bob" } })).toStrictEqual({
        customer: { id: null, name: "Bob" },
      });
    },
  );
});

const rebase = (base: Row, ours: Row, theirs: Row, opts?: FormRebaseOptions) => {
  const r = buildFormRebase(order, wrap(base), wrap(ours), wrap(theirs), opts);
  return {
    ...r,
    next: r.next.value as Row,
    patch: buildFormDiff(order, r.baseline, r.next, { cas: false }).patch,
  };
};

describe("related rows on a newer version of the record", () => {
  const pot = { id: 3, orderId: 5, product: "Pot", rev: 0 };

  // WHY: replaying the list whole removed the rows the baseline did not have.
  it("applyFormChanges: a row added without the stored ones loaded keeps them", () => {
    const { changes } = buildFormDiff(
      order,
      wrap({ id: 5 }),
      wrap({ id: 5, lines: [{ product: "Pan" }] }),
    );
    const data = wrap({ id: 5, lines: [jar, lid] });
    applyFormChanges(order, data, changes);
    expect(data.value).toStrictEqual({ id: 5, lines: [jar, lid, { product: "Pan" }] });
  });

  it("applyFormChanges: only what the user did to the rows", () => {
    const { changes } = buildFormDiff(
      order,
      wrap({ id: 5, lines: [jar, lid] }),
      wrap({ id: 5, lines: [{ ...jar, qty: 7 }] }),
    );
    const data = wrap({ id: 5, lines: [{ ...jar, product: "Jug" }, lid, pot] });
    applyFormChanges(order, data, changes);
    expect(data.value).toStrictEqual({ id: 5, lines: [{ ...jar, product: "Jug", qty: 7 }, pot] });
  });

  it("buildFormRebase: edits of different rows and fields are no conflict", () => {
    const r = rebase(
      { id: 5, lines: [jar, lid] },
      { id: 5, lines: [{ ...jar, qty: 7 }, { product: "Pan" }] },
      { id: 5, lines: [{ ...jar, product: "Jug" }, lid, pot] },
    );
    expect(r.conflicts).toEqual([]);
    expect(r.next.lines).toStrictEqual([
      { ...jar, product: "Jug", qty: 7 },
      pot,
      { product: "Pan" },
    ]);
    expect(r.patch).toStrictEqual({
      lines: { $update: [{ id: 1, qty: 7 }], $insert: [{ product: "Pan" }], $remove: [{ id: 2 }] },
    });
  });

  it.each<[string, Row[], Row[], Row[], Row[]]>([
    [
      "both changed one field",
      [{ ...jar, qty: 7 }],
      [{ ...jar, qty: 8 }],
      [{ ...jar, qty: 7 }],
      [{ ...jar, qty: 8 }],
    ],
    ["changed here, removed there", [{ ...jar, qty: 7 }], [], [{ ...jar, qty: 7 }], []],
    ["removed here, changed there", [], [{ ...jar, qty: 8 }], [], [{ ...jar, qty: 8 }]],
  ])("buildFormRebase: %s is a conflict of the list", (_, mine, upstream, ours, theirs) => {
    for (const [conflict, lines] of [["ours", ours] as const, ["theirs", theirs] as const]) {
      const r = rebase(
        { id: 5, lines: [jar] },
        { id: 5, lines: mine },
        { id: 5, lines: upstream },
        { conflict },
      );
      expect(r.conflicts).toEqual(["lines"]);
      expect(r.next.lines).toStrictEqual(lines);
    }
  });

  it("buildFormRebase: removed on both sides, or added on both with one key", () => {
    expect(
      rebase({ id: 5, lines: [jar] }, { id: 5, lines: [] }, { id: 5, lines: [] }).conflicts,
    ).toEqual([]);
    const [a, b] = [
      { slug: "a", sku: "A" },
      { slug: "a", sku: "A", name: "x" },
    ];
    const r = rebase({ id: 5, tags: [] }, { id: 5, tags: [a] }, { id: 5, tags: [b] });
    expect(r.conflicts).toEqual([]);
    expect(r.next.tags).toStrictEqual([b]);
  });

  // WHY: a line typed into while it was being saved came back twice: as stored, and as typed.
  it("buildFormRebase: a new row edited during its save is the row the server stored", () => {
    const r = rebase(
      { id: 5, lines: [jar, { product: "Pot" }] },
      { id: 5, lines: [jar, { product: "Pan" }] },
      { id: 5, lines: [jar, pot] },
    );
    expect(r.next.lines).toStrictEqual([jar, { ...pot, product: "Pan" }]);
    expect(r.patch).toStrictEqual({ lines: { $update: [{ id: 3, product: "Pan" }] } });
  });

  // WHY: the row came back a second time, and the next save stored it twice.
  it("buildFormRebase: a new row stored by a save whose answer never came is not added again", () => {
    const base = { id: 5, lines: [jar] };
    const r = rebase(
      base,
      { id: 5, lines: [jar, { product: "Pot" }] },
      { id: 5, lines: [jar, pot] },
    );
    expect(r.next.lines).toStrictEqual([jar, pot]);
    expect([r.conflicts, r.patch]).toEqual([[], {}]);
  });

  it("buildFormRebase: a new row removed during its save is removed, and no conflict", () => {
    const base = { id: 5, lines: [jar, { product: "Pot" }] };
    const r = rebase(base, { id: 5, lines: [jar] }, { id: 5, lines: [jar, pot] });
    expect(r.conflicts).toEqual([]);
    expect(r.patch).toStrictEqual({ lines: { $remove: [{ id: 3 }] } });
  });

  it("buildFormRebase: upstream read without the rows: the edits stay on those known", () => {
    const customer = { id: 9, name: "Ann" };
    const r = rebase(
      { id: 5, note: "a", lines: [jar, lid], customer },
      { id: 5, note: "a", lines: [{ ...jar, qty: 7 }], customer: { id: 9, name: "Anna" } },
      { id: 5, note: "b" },
    );
    expect(r.conflicts).toEqual([]);
    expect(r.next).toStrictEqual({
      id: 5,
      note: "b",
      lines: [{ ...jar, qty: 7 }],
      customer: { id: 9, name: "Anna" },
    });
    expect(r.patch).toStrictEqual({
      lines: { $update: [{ id: 1, qty: 7 }], $remove: [{ id: 2 }] },
      customer: { id: 9, name: "Anna" },
    });
    // rows the user did not touch are as upstream has them
    expect(rebase({ id: 5, lines: [jar] }, { id: 5, lines: [jar] }, { id: 5 }).next).toEqual({
      id: 5,
    });
  });

  // WHY: the edit of one customer was written to the other one.
  it.each(["ours", "theirs"] as const)(
    "buildFormRebase: the record points to another row now (%s): the edits of the old one are dropped",
    (conflict) => {
      const bob = { id: 10, name: "Bob" };
      for (const known of [{ id: 9, name: "Ann" }, undefined]) {
        const r = rebase(
          { id: 5, customer: known },
          { id: 5, customer: { ...known, phone: "2" } },
          { id: 5, customer: bob },
          { conflict },
        );
        expect(r.conflicts).toEqual(["customer"]);
        expect(r.next.customer).toStrictEqual(bob);
        expect(r.patch).toEqual({});
      }
    },
  );
});

describe("the patches of related rows, written to SQLite", () => {
  let db: ReturnType<typeof createAdapter>;
  const table = (type: unknown) => db.getTable(type as never) as any;
  const read = async (id: number, ...$with: string[]): Promise<Row> =>
    await table(RrOrder).findOne({
      filter: { id },
      controls: $with.length > 0 ? { $with: $with.map((name) => ({ name })) } : {},
    });
  /** A form over `loaded`, edited by `edit` and saved as a client's request. */
  const save = async (loaded: Row, edit: (row: any) => void): Promise<Row> => {
    const row = structuredClone(loaded);
    edit(row);
    const sent = JSON.parse(JSON.stringify(buildFormDiff(order, wrap(loaded), wrap(row)).patch));
    await table(RrOrder).updateOne({ id: loaded.id, ...sent }, { countToLevels: true });
    return sent;
  };
  const products = async () =>
    ((await table(RrLine).findMany({ filter: {} })) as Row[]).map((r) => String(r.product)).sort();

  beforeEach(async () => {
    db = createAdapter(":memory:");
    await syncSchema(
      db,
      [RrCustomer, RrOrder, RrLine, RrPart, RrRemark, RrTag, RrOrderTag] as never[],
      { force: true },
    );
    await table(RrCustomer).insertMany([{ name: "Ann", phone: "1" }, { name: "Bob" }]);
    await table(RrTag).insertMany([
      { slug: "red", sku: "R", name: "Red" },
      { slug: "blue", sku: "B" },
    ]);
    await table(RrOrder).insertOne({
      note: "first",
      customerId: 1,
      lines: [
        {
          product: "Jar",
          qty: 1,
          ship: { street: "Main", city: "Oslo" },
          parts: [{ name: "cap" }],
        },
        { product: "Lid", qty: 1 },
      ],
      remarks: [{ text: "a" }],
      tags: [{ slug: "red" }],
    });
  });

  it("an order read without its lines: the added one joins them", async () => {
    const loaded = await read(1);
    expect(loaded).not.toHaveProperty("lines");
    await save(loaded, (o) => {
      o.lines = [{ product: "Pot", parts: [] }];
      o.remarks = [{ text: "b" }];
    });
    expect(await products()).toEqual(["Jar", "Lid", "Pot"]);
    expect(await table(RrRemark).count({ filter: {} })).toBe(2);
  });

  it("changed, removed and added, with a line somebody else wrote meanwhile", async () => {
    const loaded = await read(1, "lines");
    await table(RrLine).insertOne({ orderId: 1, product: "Other" });
    await table(RrLine).updateOne({ id: 1, product: "Jug" });
    await save(loaded, (o) => {
      o.lines[0].qty = null;
      o.lines[0].ship.city = undefined;
      o.lines.splice(1, 1);
      o.lines.push({ product: "Pot" });
    });
    expect(await products()).toEqual(["Jug", "Other", "Pot"]);
    const jug = await table(RrLine).findOne({
      filter: { id: 1 },
      controls: { $with: [{ name: "parts" }] },
    });
    expect(jug).toMatchObject({
      product: "Jug",
      qty: null,
      ship: { street: "Main", city: null },
      parts: [{ name: "cap" }],
    });
  });

  it("the server answers [] for an order without lines, and leaves out what was not asked for", async () => {
    await table(RrOrder).insertOne({ note: "empty" });
    const loaded = await read(2, "lines", "customer");
    expect(loaded).toMatchObject({ lines: [], customer: null });
    expect(loaded).not.toHaveProperty("tags");
  });

  it("many to many: linked, unlinked, and the shared row changed", async () => {
    await table(RrOrder).insertOne({ tags: [{ slug: "red" }, { slug: "blue" }] });
    await save(await read(1), (o) => {
      o.tags = [{ slug: "blue", sku: "B" }]; // not loaded: "red" stays
    });
    expect(((await read(1, "tags")).tags as Row[]).map((t) => String(t.slug)).sort()).toEqual([
      "blue",
      "red",
    ]);
    await save(await read(1, "tags"), (o) => {
      o.tags = o.tags.filter((t: Row) => t.slug === "red");
      o.tags[0].name = "Rot";
      o.tags.push({ slug: "green", sku: "G" });
    }).then(
      () => expect.unreachable("a tag that does not exist cannot be linked"),
      (e) => expect(e.code).toBe("FK_VIOLATION"),
    );
    await save(await read(1, "tags"), (o) => {
      o.tags = o.tags.filter((t: Row) => t.slug === "red");
      o.tags[0].name = "Rot";
    });
    expect((await read(1, "tags")).tags).toEqual([{ slug: "red", sku: "R", name: "Rot" }]);
    // the other order still has both: its own links, and the changed shared row
    expect(((await read(2, "tags")).tags as Row[]).map((t) => String(t.name)).sort()).toEqual([
      "Rot",
      "null",
    ]);
  });

  it("one related row: its changed fields, never written to another one", async () => {
    const loaded = await read(1, "customer");
    await save(loaded, (o) => {
      o.customer.name = "Anna";
      o.customer.phone = undefined;
    });
    expect(await table(RrCustomer).findOne({ filter: { id: 1 } })).toMatchObject({
      name: "Anna",
      phone: null,
    });

    const refused = async (from: Row) => {
      const before = await table(RrCustomer).findMany({ filter: {} });
      await expect(
        save(from, (o) => {
          o.customer = { ...o.customer, name: "Zoe" };
        }),
      ).rejects.toThrow();
      expect(await table(RrCustomer).findMany({ filter: {} })).toEqual(before);
    };
    await refused(await read(1)); // the customer was not loaded
    const { version: _, ...unversioned } = await read(1, "customer");
    await table(RrOrder).updateOne({ id: 1, customerId: 2 });
    await refused(unversioned); // somebody chose another customer
  });

  it("related rows only, with $cas: refused once the order has changed", async () => {
    const loaded = await read(1, "lines");
    const sent = await save(loaded, (o) => o.lines.push({ product: "Pot" }));
    expect(sent.$cas).toEqual({ version: loaded.version });
    await save(loaded, (o) => o.lines.push({ product: "Late" }));
    expect(await products()).toEqual(["Jar", "Lid", "Pot"]);
  });
});
