import { useAsLocale } from "@atscript/react-form/locale";
import { ASPECT_LABELS, type PresetAspect } from "@atscript/ui-table";
import { useTableState } from "../../hooks";

export const ASPECT_ICONS: Readonly<Record<PresetAspect, string>> = {
  columns: "i-as-columns",
  filters: "i-as-filter",
  filterOps: "i-as-filter-ops",
  sorters: "i-as-sorters",
  itemsPerPage: "i-as-pin",
  grouping: "i-as-grouping",
  charts: "i-as-chart",
};

/** What a preset holds, an icon for each; those it does not hold are pale. */
export function AspectChips({
  aspects,
  className,
}: {
  aspects: PresetAspect[];
  className: string;
}) {
  const { t } = useAsLocale();
  const available = useTableState((state) => state.preset.availableAspects);
  return available.map((aspect) => (
    <span
      key={aspect}
      className={className}
      data-on={aspects.includes(aspect) ? "" : undefined}
      title={t(ASPECT_LABELS[aspect])}
    >
      <span className={ASPECT_ICONS[aspect]} aria-hidden="true" />
    </span>
  ));
}
