// @vitest-environment node
import type { Client } from "@atscript/db-client";
import { expect, it, vi } from "vitest";
import { createSSRApp, h } from "vue";
import { renderToString } from "vue/server-renderer";
import AsAnalyticalTable from "../components/as-analytical-table.vue";
import AsChart from "../components/as-chart.vue";
import AsNumbers from "../components/as-numbers.vue";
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
            default: () => [h(AsNumbers), h(AsChart, { by: "country" }), h(AsAnalyticalTable)],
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
  expect(warn).not.toHaveBeenCalled();
  warn.mockRestore();
});
