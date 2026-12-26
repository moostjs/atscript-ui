// @vitest-environment node
import type { Client } from "@atscript/db-client";
import { expect, it, vi } from "vitest";
import { createSSRApp, h } from "vue";
import { renderToString } from "vue/server-renderer";
import AsAnalyticalTable from "../components/as-analytical-table.vue";
import AsChart from "../components/as-chart.vue";
import AsKpis from "../components/as-kpis.vue";
import AsTableRoot from "../components/as-table-root.vue";

it("a server renders the table loading, and asks for nothing", async () => {
  const ask = vi.fn(() => new Promise(() => {}));
  const client = { meta: ask, pages: ask, aggregate: ask } as unknown as Client;
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const html = await renderToString(
    createSSRApp({
      render: () =>
        h(
          AsTableRoot as never,
          {
            url: "/sales",
            clientFactory: () => client,
            queryRows: false,
            grouping: { by: ["country"] },
          } as never,
          {
            default: () => [
              h(AsKpis, {
                tiles: [{ total: "revenue", label: "Revenue" }, { total: "fee" }],
                compare: "year",
                total: "fee",
              }),
              h(AsChart, { by: "country" }),
              h(AsAnalyticalTable),
            ],
          } as never,
        ),
    }),
  );
  expect(ask).not.toHaveBeenCalled();
  expect(html.match(/<tr class="as-window-skeleton-row" aria-hidden="true"/g)).toHaveLength(5);
  // The browser has another delay.
  expect(html).not.toContain("animation-delay");
  expect(html).toContain('aria-busy="true"');
  expect(html).toContain('<div class="as-chart-loading" aria-hidden="true"></div>');
  expect(html).not.toContain("<tfoot");
  // Tiles as high as they will be; the name of the second is not known yet.
  expect(html).toMatch(/<span class="as-kpi-name">(<!--.*?-->)*Revenue(<!--.*?-->)*<\/span>/u);
  const tiles = html.match(/<button [^>]*class="as-kpi as-card"[^>]*>/g)!;
  expect(tiles.map((tile) => tile.includes('aria-pressed="true"'))).toEqual([false, true]);
  expect(html.match(/<span class="as-kpi-bone"><\/span>/g)).toHaveLength(7);
  expect(warn).not.toHaveBeenCalled();
  warn.mockRestore();
});
