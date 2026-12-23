import type { ColumnDef } from "@atscript/ui";

export const contact = () => ({ name: "Ann", phones: ["1"], rating: 3 });

const base = { sortable: true, filterable: true, nullable: false };
export const columns: ColumnDef[] = [
  { ...base, path: "id", label: "Id", type: "number", order: 0 },
  { ...base, path: "name", label: "Part", type: "text", order: 1 },
];
export const rows: Record<string, unknown>[] = [
  { id: 1, name: "Bolt" },
  { id: 2, name: "Nut" },
];
