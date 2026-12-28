import type { ClientFactory } from "@atscript/ui";
import type { AsPresetEntryRow } from "@atscript/ui-table";
import { vi } from "vitest";

/** An endpoint for presets that keeps rows, and refuses the names in `refused`. */
export function presetsEndpoint(refused: string[] = []) {
  const rows: AsPresetEntryRow[] = [];
  let next = 0;
  const client = {
    query: vi.fn(async ({ filter }: { filter: { tableKey: string } }) =>
      rows
        .filter((row) => row.tableKey === filter.tableKey)
        .map((row) => ({ ...row, label: (row.data as { label?: string }).label })),
    ),
    insert: vi.fn(async (row: AsPresetEntryRow) => {
      if (refused.includes((row.data as { label: string }).label)) throw new Error("refused");
      const id = `s${++next}`;
      rows.push({ ...row, user: "ann", id });
      return { insertedId: id };
    }),
    update: vi.fn(async ({ id, data, ...others }: Partial<AsPresetEntryRow>) => {
      const row = rows.find((other) => other.id === id);
      if (!row) throw new Error("not found");
      Object.assign(row, others, { data: { ...row.data, ...data } });
    }),
    remove: vi.fn(async (id: string) => {
      rows.splice(
        rows.findIndex((row) => row.id === id),
        1,
      );
    }),
    _request: async () => ({ canPublish: true, presetLimit: 50, userId: "ann", aspects: [] }),
  };
  const clientFactory = vi.fn(() => client) as unknown as ClientFactory;
  const names = () =>
    rows.flatMap((row) => (row.type === "preset" ? (row.data as { label: string }).label : []));
  return { rows, client, clientFactory, names };
}
