import type { PointerEvent as ReactPointerEvent } from "react";
import { DEV, type PeriodCompare } from "@atscript/ui-table";
import { saysSame, useSame } from "@atscript/react-form/internal";
import { useUnit } from "@atscript/react-form/reactivity";
import {
  createTableKpis,
  kpiPointAt as corePointAt,
  type Kpi,
  type KpiLine,
  type KpiLinePoint,
  type KpiPeriod,
  type KpiSwitch,
  type SearchNote,
  type TableKpisOptions,
} from "@atscript/ui-core/table";
import { computed } from "@atscript/ui-core/reactivity";
import { asCoreEvent } from "../events";
import { useCoreState } from "./context";
import { createKeepSame, keptRef } from "./keep-same";
import { useView } from "./plain";
import type { AsTableHandle } from "./table-types";

export interface UseTableKpisReturn {
  /**
   * In the order of the options, without those whose field this user may not see. Each is the same
   * object while it says the same. They are there from the start, before their numbers; the `label`
   * of a field is empty until the table knows its fields.
   */
  tiles: Kpi[];
  /** What is compared, in words. `undefined` before the first numbers, and without a date to compare by. */
  period: KpiPeriod | undefined;
  /** One per field with more than one currency or unit: as a rule one or none. */
  switches: KpiSwitch[];
  /** The tiles have a line, or a place for it. `false`: the server has no groups by month, or the date is one as text. */
  hasLines: boolean;
  /**
   * The line above the tiles has something to say, or may have: `period` or `switches`. `false` as
   * soon as it is known that it never will, whatever the user filters.
   */
  hasHead: boolean;
  /** Also before the first numbers. Not during a silent refresh. */
  loading: boolean;
  /** The numbers there are will be replaced: newer ones are on their way. */
  outdated: boolean;
  /** Why there are no numbers; `refresh` asks again. */
  error: Error | null;
  /** There is nothing to show: this user may not see any of the totals. */
  hasNothing: boolean;
  /**
   * The rows are searched, and the server has no totals for that. `"says"`: say so here, and offer
   * `clearSearch`; `"quiet"`: another part of the page does.
   */
  searchNote: SearchNote | undefined;
  /**
   * "Offline, data from 14:05" while there is no connection and the page shows older data. Only the
   * first part of a page has it, the others have an empty text.
   */
  offlineNote: string;
  /**
   * "The server is busy, waiting…" once these numbers have waited two seconds for a server that is
   * asked too often. Of the parts of a page that wait only one has it, the others have an empty text.
   */
  busyNote: string;
  /** Takes the search text away, and leaves the filters. */
  clearSearch: () => void;
  refresh: () => void;
}

const keyOf = ({ key }: { key: string }) => key;

/**
 * All of `<AsKpis>` but its elements: a few key figures, each with its change, what this change
 * means, and its last months as a line. It takes the currency of all charts of the table along.
 * `tiles` with functions may be written inline: that asks for nothing. The table needs a
 * `grouping`; `{}` is enough.
 *
 * ```tsx
 * const { tiles } = useTableKpis({ tiles: [{ total: "revenue", better: "more" }], compare: "year" });
 * ```
 */
export function useTableKpis(options: TableKpisOptions, table?: AsTableHandle): UseTableKpisReturn {
  const state = useCoreState("useTableKpis", table);
  const kpis = useUnit(
    (live) => {
      const { compare } = live.options as { compare?: PeriodCompare };
      // For those without TypeScript.
      if (DEV && compare === undefined) {
        console.warn(
          '[atscript-ui] <AsKpis> needs `compare`: "year" (the same days last year), "before" (the period before) or {false}.',
        );
      }
      const unit = createTableKpis(state, () => live.options);
      const keepTiles = createKeepSame<Kpi>(keyOf, {
        same: {
          asked: saysSame,
          total: saysSame,
          change: saysSame,
          line: saysSame,
          loading: saysSame,
        },
      });
      const keepSwitches = createKeepSame<KpiSwitch>(keyOf, {
        // What `set` takes is what `refs` says.
        same: { refs: saysSame, set: () => true },
      });
      return {
        ...unit,
        tiles: computed(() => keepTiles(unit.tiles.value)),
        switches: computed(() => keepSwitches(unit.switches.value)),
        period: keptRef(unit.period),
      };
    },
    { options: useSame(options) },
    [state],
  );
  return useView(kpis);
}

/**
 * The month of a tile's `line` nearest to the pointer, for a line of your own: call it in
 * `onPointerMove` of the element around the line. `undefined` for a finger, which scrolls.
 */
export const kpiPointAt = (
  line: KpiLine | undefined,
  event: ReactPointerEvent,
): KpiLinePoint | undefined => corePointAt(line, asCoreEvent(event));
