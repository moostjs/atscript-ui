// @vitest-environment happy-dom
import { DOMWrapper, enableAutoUnmount } from "@vue/test-utils";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { defineComponent, h, ref } from "vue";
import { readSheets } from "../../../ui-table/src/__tests__/xlsx-reader";
import AsExportButton from "../components/as-export-button.vue";
import type { ExportSettings } from "../composables/use-table-export";
import { cleanUp, mountSales, openSalesClient, settle, type SalesClient } from "./totals-helpers";

afterEach(cleanUp);
enableAutoUnmount(afterEach);
let sales: SalesClient;
// The first press loads the code of the dialog: on a busy computer longer than a test waits.
beforeAll(async () => void (await import("../components/defaults/as-export-dialog.vue")), 60_000);
const saved: { name: string; file: Blob }[] = [];
beforeEach(async () => {
  sessionStorage.clear();
  sales = await openSalesClient();
  saved.length = 0;
  const files: Blob[] = [];
  vi.stubGlobal(
    "URL",
    Object.assign(class extends URL {}, {
      createObjectURL: (file: Blob) => `blob:${files.push(file) - 1}`,
      revokeObjectURL: () => {},
    }),
  );
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    saved.push({ name: this.download, file: files[Number(this.href.slice(5))]! });
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const EXCEL = { format: "xlsx", filename: "sales", columns: ["id", "channel", "revenue"] };

/** The page with a table of 120 sales, and the button pressed unless `isOpen` is `false`. */
async function open(
  props: Record<string, unknown> = EXCEL,
  { controls, isOpen = true }: { controls?: object; isOpen?: boolean } = {},
) {
  const exported = vi.fn();
  const failed = vi.fn();
  const out = mountSales(
    sales,
    { grouping: { by: ["country"] }, queryRows: true, limit: 50, ...(controls && { controls }) },
    () => [h(AsExportButton, { ...props, onExported: exported, onError: failed } as never)],
  );
  await settle();
  const main = () => out.wrapper.get<HTMLElement>(".as-export-button-btn");
  const page = new DOMWrapper(document.body);
  const dialog = () => page.find<HTMLElement>("[role=dialog]");
  const find = (selector: string, text: string) => {
    const found = dialog()
      .findAll(selector)
      .find((one) => one.text() === text || one.attributes("aria-label") === text);
    if (!found) throw new Error(`There is no "${text}".`);
    return found;
  };
  const press = async (text: string) => {
    await find("button", text).trigger("click");
    await settle();
  };
  /** Of the choices and the ticks. */
  const pick = async (text: string) => {
    const input = find("label", text).get<HTMLInputElement>("input");
    input.element.click();
    await settle();
  };
  const on = () =>
    dialog()
      .findAll("label")
      .filter((one) => one.get<HTMLInputElement>("input").element.checked)
      .map((one) => one.text());
  const show = async () => {
    await main().trigger("click");
    await settle();
  };
  if (isOpen) await show();
  const said = () => out.wrapper.get("[role=status]").text();
  return { ...out, exported, failed, main, dialog, find, press, pick, on, show, said };
}

/** Holds the pages after the first one back; gives their signals. */
function holdPages(count = 50_000): AbortSignal[] {
  const read = sales.pages.getMockImplementation()!;
  const signals: AbortSignal[] = [];
  sales.pages.mockImplementation((async (...args: unknown[]) => {
    const [query, page, size, options] = args as [never, number, number, { signal: AbortSignal }];
    if (page > 1) {
      signals.push(options.signal);
      return new Promise(() => {});
    }
    return { ...(await read(query, page, size)), count };
  }) as never);
  return signals;
}

describe("<AsExportButton> with its dialog", () => {
  it("opens it with the defaults of the page, ready to go, and saves what it says", async () => {
    const { main, dialog, on, press, said, exported } = await open({
      ...EXCEL,
      content: "both",
      totals: true,
    });
    expect(main().attributes("aria-haspopup")).toBe("dialog");
    expect(saved).toHaveLength(0);
    expect(on()).toEqual(["Excel", "Both", "Totals below"]);
    expect(document.activeElement?.textContent?.trim()).toBe("Export");
    expect(dialog().text()).toContain("120 rows");
    expect(
      dialog()
        .findAll("[role=tab]")
        .map((one) => one.text()),
    ).toEqual(["sales", "Groups"]);
    expect(dialog().text()).toContain("and 117 more rows");
    await press("Export");
    await vi.waitFor(() => expect(exported).toHaveBeenCalledOnce());
    await settle();
    expect(saved[0]!.name).toMatch(/^sales-\d{4}-\d\d-\d\d\.xlsx$/);
    expect([...(await readSheets(saved[0]!.file)).keys()]).toEqual(["sales", "Groups"]);
    expect([dialog().exists(), said()]).toEqual([false, "Export finished"]);
    expect(document.activeElement).toBe(main().element);
  });

  it("CSV has no sheets, and the mark for Excel; what it cannot have keeps its tick", async () => {
    const { press, pick, on, dialog } = await open({ ...EXCEL, totals: true });
    await pick("CSV");
    expect(on()).toEqual(["CSV", "Rows"]);
    expect(dialog().text()).toContain("only in Excel");
    expect(dialog().get("pre").text()).toMatch(/^Id,Channel,Revenue,Currency/);
    await pick("Excel");
    expect(on()).toEqual(["Excel", "Rows", "Totals below"]);
    await pick("CSV");
    await press("Export");
    await vi.waitFor(() => expect(saved).toHaveLength(1));
    const bytes = new Uint8Array(await saved[0]!.file.arrayBuffer());
    expect(Array.from(bytes.slice(0, 3))).toEqual([0xef, 0xbb, 0xbf]);
  });

  it("leaves a column out, and remembers the choice but not that", async () => {
    const { press, pick, on, show, dialog } = await open();
    await dialog().get(".as-export-dialog-more").trigger("click");
    await pick("Channel");
    await pick("A sheet with the filters");
    expect(dialog().get(".as-export-dialog-more").text()).toBe("2 of 3");
    await press("Export");
    await vi.waitFor(() => expect(saved).toHaveLength(1));
    const sheets = await readSheets(saved[0]!.file);
    expect(sheets.get("sales")![0]!.cells).toEqual(["Id", "Revenue", "Currency"]);
    await settle();
    await show();
    expect(on()).toEqual(["Excel", "Rows", "A sheet with the filters"]);
    expect(dialog().text()).toContain("These are your settings from last time.");
    expect(dialog().get(".as-export-dialog-more").text()).toBe("3 of 3");
    await press("Back to the usual ones");
    expect(on()).toEqual(["Excel", "Rows"]);
    expect(dialog().text()).not.toContain("last time");
  });

  it("without a column it cannot export; Enter on a choice exports", async () => {
    const { pick, find, dialog } = await open({ ...EXCEL, columns: ["id"] });
    await dialog().get(".as-export-dialog-more").trigger("click");
    await pick("Id");
    const go = () => find("button", "Export").attributes("disabled");
    expect(go()).toBeDefined();
    await pick("Id");
    expect(go()).toBeUndefined();
    await find("label", "Excel").get("input").trigger("keydown", { key: "Enter" });
    await vi.waitFor(() => expect(saved).toHaveLength(1));
  });

  it("can be hidden while it runs; the button tells how far it is, and opens it again", async () => {
    const { press, main, dialog, show, said } = await open({
      ...EXCEL,
      format: "csv",
      pageSize: 30,
    });
    const signals = holdPages();
    await press("Export");
    await vi.waitFor(() =>
      expect(dialog().get("[role=progressbar]").attributes("aria-valuetext")).toBe(
        "30 of 50,000 rows",
      ),
    );
    await press("Hide");
    expect(dialog().exists()).toBe(false);
    expect([main().text(), said()]).toEqual(["30 of 50,000 rows", "Export is running"]);
    expect(main().attributes("aria-disabled")).toBeUndefined();
    expect(signals.some((signal) => signal.aborted)).toBe(false);
    await show();
    await press("Cancel the export");
    expect(signals.every((signal) => signal.aborted)).toBe(true);
    expect(dialog().find("[role=progressbar]").exists()).toBe(false);
    expect(document.activeElement?.textContent?.trim()).toBe("Export");
    expect(saved).toHaveLength(0);
  });

  it("an error leads back to the settings", async () => {
    const { press, pick, on, dialog, failed } = await open();
    await pick("A sheet with the filters");
    sales.pages.mockRejectedValueOnce(new Error("no connection"));
    await press("Export");
    await vi.waitFor(() => expect(failed).toHaveBeenCalledOnce());
    await settle();
    expect(dialog().get("[role=alert]").text()).toContain("nothing was saved");
    expect(on()).toEqual(["Excel", "Rows", "A sheet with the filters"]);
    await press("Export");
    await vi.waitFor(() => expect(saved).toHaveLength(1));
  });

  it("gives the choice as data with v-model, and takes it", async () => {
    const choice = ref<ExportSettings | undefined>({ filters: true });
    const { press, pick, on, show } = await open({
      ...EXCEL,
      get choice() {
        return choice.value;
      },
      "onUpdate:choice": (next: ExportSettings | undefined) => (choice.value = next),
    });
    expect(on()).toEqual(["Excel", "Rows", "A sheet with the filters"]);
    await pick("CSV");
    expect(choice.value).toEqual({ filters: true });
    await press("Export");
    await vi.waitFor(() => expect(saved).toHaveLength(1));
    expect(choice.value).toEqual({
      format: "csv",
      content: "rows",
      totals: false,
      filters: true,
      values: {},
    });
    await settle();
    await show();
    await press("Back to the usual ones");
    expect(choice.value).toBeUndefined();
  });

  it("`controls` replace the dialog, or leave it out", async () => {
    const Own = defineComponent({
      props: { exporter: { type: Object, required: true } },
      setup: (props) => () =>
        h("button", { class: "own", onClick: () => props.exporter.run({ filename: "mine" }) }),
    });
    const { wrapper } = await open({ filename: "sales" }, { controls: { exportDialog: Own } });
    await wrapper.get(".own").trigger("click");
    await vi.waitFor(() => expect(saved.map(({ name }) => name)).toEqual(["mine.csv"]));
    wrapper.unmount();
    const { main } = await open({ filename: "sales" }, { controls: { exportDialog: null } });
    expect(main().attributes("aria-haspopup")).toBeUndefined();
    await vi.waitFor(() =>
      expect(saved.map(({ name }) => name)).toEqual(["mine.csv", "sales.csv"]),
    );
  });
});
