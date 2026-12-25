import { useEffect, useState } from "react";
import type { ColumnDef } from "@atscript/ui";
import { ROW_ACTIONS_PATH } from "@atscript/ui-core/table";
import { DEV } from "@atscript/ui-table";
import { useTableState } from "../../hooks";

/** In development: says when a key of `cells` or `headers` is no column, such as a mistyped one. */
export function useColumnCheck(
  prop: "cells" | "headers",
  map: Readonly<Record<string, unknown>> | undefined,
  rendered: readonly ColumnDef[],
): void {
  const all = useTableState((state) => state.allColumns);
  const [warned] = useState(() => new Set<string>());
  useEffect(() => {
    // Its columns are not known yet.
    if (!DEV || !map || all.length === 0) return;
    const known = new Set([ROW_ACTIONS_PATH, ...[...all, ...rendered].map(({ path }) => path)]);
    for (const path of Object.keys(map)) {
      if (known.has(path) || warned.has(path)) continue;
      warned.add(path);
      console.warn(
        `[atscript-ui] \`${prop}\` has "${path}", which is no column of the table, or none its ` +
          `user may read. The columns are ${all.map((column) => column.path).join(", ")}.`,
      );
    }
  }, [prop, map, all, rendered, warned]);
}
