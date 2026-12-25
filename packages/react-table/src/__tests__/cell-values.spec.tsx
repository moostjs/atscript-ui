import type { ColumnDef } from "@atscript/ui";
import { expect, it } from "vitest";
import { AsTable, AsTableRoot, createDefaultCellTypes } from "../index";
import { render } from "./helpers";

const TYPES = "text number boolean enum ref date datetime relative array object union".split(" ");
const types = createDefaultCellTypes();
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
  const { container } = await render(
    <AsTableRoot rows={rows} columns={columns} types={types} rowValueFn={(row) => row.id}>
      <AsTable />
    </AsTableRoot>,
  );
  const shown = [...container.querySelectorAll("tbody tr")].map((row) =>
    [...row.querySelectorAll("td")].slice(0, TYPES.length).map((cell) => cell.textContent),
  );
  expect(shown.slice(0, VALUES.length)).toEqual(VALUES.map(([, texts]) => texts));
  expect(shown).toHaveLength(values.length);
});
