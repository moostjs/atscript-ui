import type { ColumnDef } from "@atscript/ui";
import { flushPromises, mount } from "@vue/test-utils";
import { expect, it } from "vitest";
import { h } from "vue";
import { AsTable, AsTableRoot, createDefaultCellTypes } from "../index";

const TYPES = "text number boolean enum ref date datetime relative array object union".split(" ");
const words = (text: string) => [text, text, text, text, text];
const day = new Date("2026-10-05T10:00:00.000Z");
/** A value, and what the cells of `TYPES` show for it. */
const VALUES: [unknown, string[]][] = [
  [null, TYPES.map(() => "")],
  [{ a: 1 }, [...words('{"a":1}'), "", "", "", "", "{}", "{}"]],
  [Number.NaN, [...words("NaN"), "", "", "", "", "", "NaN"]],
  [10n, [...words("10"), "", "", "", "", "", "10"]],
  [true, [...words("Yes"), "Yes", "Yes", "Yes", "", "", "Yes"]],
];
/** Every type takes a list and a date too. */
const MORE = [[1, { a: 1 }], [null, 10n], day, new Date(Number.NaN)];

it("a cell of any type shows a value of another kind, and never throws", async () => {
  const columns = TYPES.map((type) => ({ path: type, label: type, type })) as ColumnDef[];
  const values = [...VALUES.map(([value]) => value), ...MORE];
  const rows = values.map((value, id) => ({
    id,
    ...Object.fromEntries(TYPES.map((type) => [type, value])),
  }));
  const wrapper = mount(AsTableRoot as never, {
    props: {
      rows,
      columns,
      types: createDefaultCellTypes(),
      rowValueFn: (row: { id: number }) => row.id,
    } as never,
    slots: { default: () => h(AsTable) },
  });
  await flushPromises();
  const shown = wrapper.findAll("tbody tr").map((row) =>
    row
      .findAll("td")
      .slice(0, TYPES.length)
      .map((cell) => cell.text()),
  );
  expect(shown.slice(0, VALUES.length)).toEqual(VALUES.map(([, texts]) => texts));
  expect(shown).toHaveLength(values.length);
});
