// @vitest-environment happy-dom
import { enableAutoUnmount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { h, ref } from "vue";
import { readSheets } from "../../../ui-table/src/__tests__/xlsx-reader";
import AsExportButton from "../components/as-export-button.vue";
import { ExportError, type ExportResult } from "../composables/use-table-export";
import {
  cleanUp,
  mountSales,
  openSalesClient,
  saleRowsOfTest,
  settle,
  type SalesClient,
} from "./totals-helpers";

afterEach(cleanUp);
enableAutoUnmount(afterEach);
let sales: SalesClient;
const saved: { name: string; file: Blob }[] = [];
beforeEach(async () => {
  sales = await openSalesClient();
  saved.length = 0;
  const files = new Map<string, Blob>();
  vi.stubGlobal(
    "URL",
    Object.assign(class extends URL {}, {
      createObjectURL: (file: Blob) => {
        files.set(`blob:${files.size}`, file);
        return `blob:${files.size - 1}`;
      },
      revokeObjectURL: () => {},
    }),
  );
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    saved.push({ name: this.download, file: files.get(this.href)! });
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** The button that exports at once; the dialog has a spec of its own. */
async function open(props: Record<string, unknown> = {}, slots: Record<string, unknown> = {}) {
  const shown = ref(true);
  const exported = vi.fn<(result: ExportResult) => void>();
  const failed = vi.fn<(error: Error) => void>();
  const out = mountSales(sales, { grouping: { by: ["country"] } }, () =>
    shown.value
      ? [
          h(
            AsExportButton,
            { direct: true, ...props, onExported: exported, onError: failed } as never,
            slots as never,
          ),
        ]
      : [],
  );
  await settle();
  const { wrapper } = out;
  const button = () => wrapper.get(".as-export-button-btn");
  const cancel = () => wrapper.find(".as-export-button-cancel");
  const said = () => wrapper.get("[role=status]").text();
  const press = async () => {
    await button().trigger("click");
    await settle();
  };
  return { ...out, shown, exported, failed, button, cancel, said, press };
}

describe("<AsExportButton direct>", () => {
  it("saves a CSV file, and says so", async () => {
    const { press, button, said, exported } = await open({ filename: "sales", columns: ["id"] });
    expect([button().text(), said()]).toEqual(["Export", ""]);
    await press();
    await vi.waitFor(() => expect(saved).toHaveLength(1));
    await settle();
    expect(saved[0]!.name).toBe("sales.csv");
    expect(exported.mock.calls[0]![0].rowCount).toBe(saleRowsOfTest.length);
    expect([button().text(), said()]).toEqual(["Export", "Export finished"]);
  });

  it("saves an Excel file with groups, totals and filters", async () => {
    const { press } = await open({
      format: "xlsx",
      content: "both",
      totals: true,
      filters: true,
      columns: ["id", "revenue"],
    });
    await press();
    await vi.waitFor(() => expect(saved).toHaveLength(1));
    expect(saved[0]!.name).toBe("export.xlsx");
    const sheets = await readSheets(saved[0]!.file);
    expect([...sheets.keys()]).toEqual(["export", "Groups", "Filters"]);
    expect(sheets.get("export")!.at(-1)!.cells[0]).toBe("Total");
  });

  it("says after two seconds that the server is busy, and goes on by itself", async () => {
    const { button, said } = await open({ columns: ["id"] });
    vi.useFakeTimers();
    sales.pages.mockRejectedValueOnce(
      Object.assign(new Error("Busy"), { status: 429, errors: [{ params: { retryAfter: 5 } }] }),
    );
    await button().trigger("click");
    await vi.advanceTimersByTimeAsync(1900);
    expect([button().text(), said()]).toEqual(["…", "Export is running"]);
    await vi.advanceTimersByTimeAsync(200);
    const busy = "The server is busy, waiting…";
    expect([button().text(), said()]).toEqual([busy, busy]);
    await vi.advanceTimersByTimeAsync(5000);
    vi.useRealTimers();
    await vi.waitFor(() => expect(saved).toHaveLength(1));
    await settle();
    expect([button().text(), said()]).toEqual(["Export", "Export finished"]);
  });

  it("shows how far it is; Cancel ends it, and the focus goes back to the button", async () => {
    const read = sales.pages.getMockImplementation()!;
    let signal: AbortSignal | undefined;
    sales.pages.mockImplementation(async (...args) => {
      const [query, page, size, options] = args as unknown as [never, number, number, never];
      if (page > 1) {
        ({ signal } = options as { signal: AbortSignal });
        return new Promise(() => {});
      }
      return read(query, page, size);
    });
    const { press, button, cancel, said, exported, failed, wrapper } = await open({ pageSize: 30 });
    await press();
    expect(button().text()).toBe("30 of 120 rows");
    expect(button().attributes()).toMatchObject({
      "aria-label": "Export is running",
      "aria-disabled": "true",
    });
    expect(wrapper.get(".as-export-button-fill").attributes("style")).toContain("25");
    // Not each page is said.
    expect(said()).toBe("Export is running");
    await press();
    expect(sales.pages.mock.calls).toHaveLength(4);
    (cancel().element as HTMLElement).focus();
    await cancel().trigger("click");
    await settle();
    expect(signal!.aborted).toBe(true);
    expect([said(), button().text(), cancel().exists()]).toEqual([
      "Export cancelled",
      "Export",
      false,
    ]);
    expect(document.activeElement).toBe(button().element);
    expect([exported.mock.calls.length, failed.mock.calls.length, saved.length]).toEqual([0, 0, 0]);
  });

  it("says that it did not work, and can be pressed again", async () => {
    sales.pages.mockRejectedValueOnce(new Error("no connection"));
    const { press, wrapper, failed } = await open();
    await press();
    expect(wrapper.get("[role=alert]").text()).toBe(
      "The export did not work, and nothing was saved. Try again.",
    );
    expect(failed.mock.calls[0]![0].message).toBe("no connection");
    await press();
    await vi.waitFor(() => expect(saved).toHaveLength(1));
    await settle();
    expect(wrapper.find("[role=alert]").exists()).toBe(false);
  });

  it("names the limit of Excel", async () => {
    sales.pages.mockResolvedValue({ data: [], count: 5e6, page: 1, itemsPerPage: 9, pages: 1 });
    const { press, wrapper, failed } = await open({ format: "xlsx" });
    await press();
    await vi.waitFor(() => expect(failed).toHaveBeenCalled());
    await settle();
    expect(failed.mock.calls[0]![0]).toBeInstanceOf(ExportError);
    expect(wrapper.get("[role=alert]").text()).toContain("1,048,476 rows");
  });

  it("takes the options as one object; a prop of its own wins", async () => {
    const settings = { format: "xlsx", filename: "kept", totals: true, columns: ["id", "revenue"] };
    const { press } = await open({ settings, filename: "own" });
    await press();
    await vi.waitFor(() => expect(saved).toHaveLength(1));
    expect(saved[0]!.name).toBe("own.xlsx");
    const sheets = await readSheets(saved[0]!.file);
    expect(sheets.get("own")!.at(-1)!.cells[0]).toBe("Total");
  });

  it("has another content, and the file comes when the button and its table are gone", async () => {
    const read = sales.pages.getMockImplementation()!;
    let answer!: () => void;
    const held = new Promise<void>((resolve) => (answer = resolve));
    sales.pages.mockImplementation(async (...args) => held.then(() => read(...args)));
    const { press, button, shown, wrapper } = await open(
      { pageSize: 30 },
      { default: ({ running }: { running: boolean }) => (running ? "…" : "Excel") },
    );
    expect(button().text()).toBe("Excel");
    await press();
    expect(button().text()).toBe("…");
    shown.value = false;
    await settle();
    wrapper.unmount();
    expect(saved).toHaveLength(0);
    answer();
    await vi.waitFor(() => expect(saved).toHaveLength(1));
    // More than one page, each after the table had gone.
    expect((await saved[0]!.file.text()).split("\r\n").length).toBeGreaterThan(120);
  });

  it("an export that fails after its button had gone is told to the app", async () => {
    const { press, shown, wrapper, failed } = await open();
    const { config } = wrapper.vm.$.appContext;
    config.errorHandler = vi.fn();
    let refuse!: (error: Error) => void;
    sales.pages.mockImplementation(() => new Promise((_, reject) => (refuse = reject)));
    await press();
    shown.value = false;
    await settle();
    refuse(new Error("no connection"));
    await vi.waitFor(() => expect(config.errorHandler).toHaveBeenCalledOnce());
    expect(vi.mocked(config.errorHandler).mock.calls[0]![0]).toMatchObject({
      message: "no connection",
    });
    expect(failed).not.toHaveBeenCalled();
  });
});
