import type { DemoTable } from "./tables";

export type Perms = Readonly<
  Record<string, Readonly<{ read: boolean; write: boolean; columns?: readonly string[] }>>
>;

export function filterNavByPermissions(tables: DemoTable[], perms?: Perms | null): DemoTable[] {
  if (!perms) return [];
  return tables.filter((t) => perms[t.resource]?.read);
}
