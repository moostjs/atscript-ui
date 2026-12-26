/**
 * What the state of a table needs for its grouping: `@atscript/ui-table/grouping`, an entry of its
 * own, so that a table without one does not load it.
 *
 * @internal Shared with `@atscript/ui-core`.
 */
export {
  defaultTotals,
  groupingDimensions,
  groupingMeasures,
  isBareMoment,
  measureRefs,
  resolveGrouping,
  ROW_COUNT,
  sameGrouping,
  totalFnsOf,
} from "./normalize";
export { applyGroupingUrl, readGroupingUrl } from "./grouping-url";
