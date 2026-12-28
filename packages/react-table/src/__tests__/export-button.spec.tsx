import { act, StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readSheets } from "../../../ui-table/src/__tests__/xlsx-reader";
import {
  AsExportButton,
  AsTableRoot,
  downloadExport,
  ExportError,
  type AsExportButtonProps,
  type ExportResult,
} from "../index";
import { button, click, render, settle } from "./helpers";
import { salesServer } from "./sales";

type Api = Awaited<ReturnType<typeof salesServer>>;
const saved: { name: string; file: Blob }[] = [];
beforeEach(() => {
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

/** The button that exports at once; the dialog has a spec of its own. */
async function open(api: Api, props: AsExportButtonProps = {}) {
  const page = (own: AsExportButtonProps) => (
    <StrictMode>
      <AsTableRoot
        url={api.url}
        clientFactory={api.clientFactory}
        defaultGrouping={{ by: ["country"] }}
        queryRows={false}
      >
        <AsExportButton direct {...own} />
      </AsTableRoot>
    </StrictMode>
  );
  const view = await render(page(props));
  await vi.waitFor(() => expect(api.meta).toHaveBeenCalled());
  await settle();
  const main = () => view.container.querySelector<HTMLElement>(".as-export-button-btn")!;
  return {
    ...view,
    main,
    said: () => view.container.querySelector("[role=status]")!.textContent,
    failure: () => view.container.querySelector("[role=alert]")?.textContent,
    change: (own: AsExportButtonProps) => view.rerender(page(own)),
    press: async () => {
      await click(main());
      await settle();
    },
  };
}

describe("<AsExportButton direct>", () => {
  it("saves an Excel file with groups, totals and filters, with the props it has when pressed", async () => {
    const onExported = vi.fn<(result: ExportResult) => void>();
    const { press, change, main, said, container } = await open(await salesServer(), {
      id: "own",
      className: "mine",
    });
    expect(container.querySelector("#own")!.className).toBe("as-export-button mine");
    expect([main().textContent, said()]).toEqual(["Export", ""]);
    await change({
      format: "xlsx",
      filename: "sales",
      content: "both",
      totals: true,
      filters: true,
      columns: ["id", "revenue"],
      onExported,
    });
    await press();
    await vi.waitFor(() => expect(onExported).toHaveBeenCalled());
    await settle();
    expect(saved[0]!.name).toBe("sales.xlsx");
    const sheets = await readSheets(saved[0]!.file);
    expect([...sheets.keys()]).toEqual(["sales", "Groups", "Filters"]);
    expect(sheets.get("sales")!.at(-1)!.cells[0]).toBe("Total");
    expect([main().textContent, said()]).toEqual(["Export", "Export finished"]);
  });

  it("says after two seconds that the server is busy, and goes on by itself", async () => {
    const api = await salesServer();
    const { main, said } = await open(api, { columns: ["id"] });
    vi.useFakeTimers();
    const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
    api.pages.mockRejectedValueOnce(
      Object.assign(new Error("Busy"), { status: 429, errors: [{ params: { retryAfter: 5 } }] }),
    );
    act(() => main().click());
    await wait(1900);
    expect([main().textContent, said()]).toEqual(["…", "Export is running"]);
    await wait(200);
    const busy = "The server is busy, waiting…";
    expect([main().textContent, said()]).toEqual([busy, busy]);
    await wait(5000);
    vi.useRealTimers();
    await vi.waitFor(() => expect(saved).toHaveLength(1));
    await settle();
    expect([main().textContent, said()]).toEqual(["Export", "Export finished"]);
  });

  it("shows how far it is; Cancel ends it, and the focus goes back to the button", async () => {
    const api = await salesServer();
    const read = api.pages.getMockImplementation()!;
    const signals: AbortSignal[] = [];
    (api.pages as ReturnType<typeof vi.fn>).mockImplementation(
      (query, page, size, options: { signal: AbortSignal }) => {
        if (page === 1) return read(query, page, size);
        signals.push(options.signal);
        return new Promise(() => {});
      },
    );
    const onError = vi.fn();
    const { press, main, said, container } = await open(api, { pageSize: 6, onError });
    await press();
    expect(main().textContent).toBe("6 of 24 rows");
    expect(main().getAttribute("aria-label")).toBe("Export is running");
    expect(said()).toBe("Export is running");
    await press();
    expect(signals).toHaveLength(3);
    const cancel = button(container, "Cancel");
    cancel.focus();
    await click(cancel);
    await settle();
    expect(signals.every((signal) => signal.aborted)).toBe(true);
    expect([main().textContent, said()]).toEqual(["Export", "Export cancelled"]);
    expect(document.activeElement).toBe(main());
    expect([onError.mock.calls.length, saved.length]).toEqual([0, 0]);
  });

  it("says that it did not work, and can be pressed again", async () => {
    const api = await salesServer();
    api.pages.mockRejectedValueOnce(new Error("no connection"));
    const onError = vi.fn();
    const { press, failure } = await open(api, { onError });
    await press();
    expect(failure()).toBe("The export did not work, and nothing was saved. Try again.");
    expect(onError.mock.calls[0]![0].message).toBe("no connection");
    await press();
    await vi.waitFor(() => expect(saved.map(({ name }) => name)).toEqual(["export.csv"]));
    await settle();
    expect(failure()).toBeUndefined();
  });

  it("takes the options as one object, and the file comes when the page is gone", async () => {
    const api = await salesServer();
    const read = api.pages.getMockImplementation()!;
    let answer!: () => void;
    const held = new Promise<void>((resolve) => (answer = resolve));
    api.pages.mockImplementation(async (...args) => held.then(() => read(...args)));
    const onExported = vi.fn<(result: ExportResult) => void>();
    const settings = { format: "csv", filename: "kept" } as const;
    const { press, unmount } = await open(api, {
      settings,
      filename: "own",
      pageSize: 6,
      onExported,
    });
    await press();
    unmount();
    expect(saved).toHaveLength(0);
    answer();
    await vi.waitFor(() => expect(onExported).toHaveBeenCalled());
    expect(saved.map(({ name }) => name)).toEqual(["own.csv"]);
    expect(onExported.mock.calls[0]![0].rowCount).toBe(24);
  });

  it("names the limit of Excel, and shows what the app gives it", async () => {
    const api = await salesServer();
    api.pages.mockResolvedValue({ data: [], count: 5e6, page: 1, itemsPerPage: 9, pages: 1 });
    const onError = vi.fn();
    const { press, failure, main } = await open(api, {
      format: "xlsx",
      onError,
      children: ({ running }) => (running ? "…" : "Excel"),
    });
    expect(main().textContent).toBe("Excel");
    await press();
    await vi.waitFor(() => expect(onError).toHaveBeenCalled());
    await settle();
    expect(onError.mock.calls[0]![0]).toBeInstanceOf(ExportError);
    expect(failure()).toContain("1,048,476 rows");
  });
});

it("downloadExport refuses lists of values", () => {
  expect(() =>
    downloadExport({
      format: "rows",
      columns: [],
      columnPaths: [],
      rowCount: 0,
      missingTexts: [],
      rows: [],
    }),
  ).toThrow("needs a file");
});
