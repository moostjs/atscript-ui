import { ROW_ACTIONS_TYPE } from "@atscript/ui-core/table";
import type { AsCellComponent, AsCells } from "../types";
import type { ColumnDef } from "@atscript/ui";

const OURS = new WeakSet<AsCellComponent>();

/** Ours show another row as well as the one they showed first: a table reuses their elements. */
export function markOurs(cells: Iterable<AsCellComponent | undefined>): void {
  for (const cell of cells) if (cell) OURS.add(cell);
}

/**
 * Whether a cell may have state of its own, such as an input: one of the app. Its row then has to
 * keep its elements, wherever it goes.
 */
export function mayHaveState(
  { path, type }: ColumnDef,
  custom: AsCells,
  components: Readonly<Record<string, AsCellComponent>>,
): boolean {
  return !!custom[path] || (type !== ROW_ACTIONS_TYPE && !OURS.has(components[path]!));
}
