import { createChartShown, type ChartPoint, type ChartShown } from "@atscript/ui-core/table";
import { toValue, type MaybeRefOrGetter } from "vue";

/**
 * The one point whose amount a chart names, in a head of your own: `shown` is the point under the
 * pointer or with the focus, else the chosen one. `show` goes to {@link useAsChartList}.
 */
export function useAsChartShown(points: MaybeRefOrGetter<readonly ChartPoint[]>): ChartShown {
  return createChartShown(() => toValue(points));
}
