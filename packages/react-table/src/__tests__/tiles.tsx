import { AsKpis, type AsKpisProps, type KpiTile } from "../index";
import { COUNT } from "./sales-page";

export const TILES: KpiTile[] = [
  { total: "revenue", better: "more" },
  { total: COUNT, label: "Sales", better: "more" },
  { total: { fn: "avg", field: "score" } },
];

export const Tiles = (props: Partial<AsKpisProps>) => (
  <AsKpis tiles={TILES} compare="year" {...props} />
);
