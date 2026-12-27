import type { ColumnDef } from "@atscript/ui";
import { serverWaitOf } from "./server-wait";
import type { ReactiveTableState } from "./types";

/** The dictionary texts for the codes of one export, which waits for them as for its rows. */
export interface ExportTexts {
  /** Never rejects because of a text: the file then has the code alone, and {@link missing} says so. */
  load: (
    columns: readonly ColumnDef[],
    rows: readonly Record<string, unknown>[],
    /** The path of the column whose codes `rows` have, when these are no rows of the table. */
    path?: string,
  ) => Promise<void>;
  /** Paths of the columns with a code whose text could not be read. */
  missing: () => string[];
}

export function createExportTexts(
  state: ReactiveTableState,
  signal: AbortSignal | undefined,
): ExportTexts {
  const missing = new Set<string>();
  const { signal: never } = new AbortController();
  return {
    async load(columns, rows, path) {
      await Promise.all(
        columns.map(async (column) => {
          try {
            await serverWaitOf(state).read(
              () => state.loadValueTexts([column], rows, { isStrict: true }),
              signal ?? never,
            );
          } catch {
            signal?.throwIfAborted();
            missing.add(path ?? column.path);
          }
        }),
      );
    },
    missing: () => [...missing],
  };
}
