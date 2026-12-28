import { StrictMode, useState } from "react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { readSheets } from "../../../ui-table/src/__tests__/xlsx-reader";
import {
  AsExportButton,
  AsTableRoot,
  type AsExportButtonProps,
  type AsTableControls,
  type ExportSettings,
} from "../index";
import { button, click, press as pressKey, render, settle } from "./helpers";
import { salesServer } from "./sales";

type Api = Awaited<ReturnType<typeof salesServer>>;
// The first press loads the code of the dialog: on a busy computer longer than a test waits.
beforeAll(async () => void (await import("../components/defaults/as-export-dialog")), 60_000);
const saved: { name: string; file: Blob }[] = [];
beforeEach(() => {
  sessionStorage.clear();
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

const EXCEL: AsExportButtonProps = {
  format: "xlsx",
  filename: "sales",
  columns: ["id", "channel", "revenue"],
};

/** The page with a table of 24 sales, and the button pressed. */
async function open(
  props: AsExportButtonProps = EXCEL,
  { controls, api }: { controls?: AsTableControls; api?: Api } = {},
) {
  const server = api ?? (await salesServer());
  const view = await render(
    <StrictMode>
      <AsTableRoot
        url={server.url}
        clientFactory={server.clientFactory}
        defaultGrouping={{ by: ["country"] }}
        controls={controls}
      >
        <AsExportButton {...props} />
      </AsTableRoot>
    </StrictMode>,
  );
  await vi.waitFor(() => expect(server.pages).toHaveBeenCalled());
  await settle();
  const main = () => view.container.querySelector<HTMLElement>(".as-export-button-btn")!;
  const dialog = () => document.querySelector<HTMLElement>("[role=dialog]")!;
  const labels = () => [...dialog().querySelectorAll("label")];
  const pick = (text: string) =>
    click(
      labels()
        .find((label) => label.textContent === text)!
        .querySelector("input"),
    );
  const show = async () => {
    await click(main());
    await vi.waitFor(() => expect(dialog()).toBeTruthy());
    await settle();
  };
  return {
    ...view,
    server,
    main,
    dialog,
    pick,
    show,
    press: (text: string) => click(button(dialog(), text)),
    on: () =>
      labels()
        .filter((label) => label.querySelector("input")!.checked)
        .map((label) => label.textContent),
    said: () => view.container.querySelector("[role=status]")!.textContent,
  };
}

/** Holds the pages after the first one back; gives their signals. */
function holdPages(api: Api, count = 50_000): AbortSignal[] {
  const read = api.pages.getMockImplementation()!;
  const signals: AbortSignal[] = [];
  (api.pages as ReturnType<typeof vi.fn>).mockImplementation(
    async (query, page, size, options: { signal: AbortSignal }) => {
      if (page === 1) return { ...(await read(query, page, size)), count };
      signals.push(options.signal);
      return new Promise(() => {});
    },
  );
  return signals;
}

describe("<AsExportButton> with its dialog", () => {
  it("opens it with the defaults of the page, ready to go, and saves what it says", async () => {
    const onExported = vi.fn();
    const page = await open({ ...EXCEL, content: "both", totals: true, onExported });
    const { main, dialog, on, press, said, show } = page;
    expect(main().getAttribute("aria-haspopup")).toBe("dialog");
    await show();
    expect(saved).toHaveLength(0);
    expect(on()).toEqual(["Excel", "Both", "Totals below"]);
    expect(document.activeElement?.textContent).toBe("Export");
    expect(dialog().textContent).toContain("24 rows");
    expect(dialog().textContent).toContain("and 21 more rows");
    await press("Export");
    await vi.waitFor(() => expect(onExported).toHaveBeenCalledOnce());
    await settle();
    expect(saved[0]!.name).toMatch(/^sales-\d{4}-\d\d-\d\d\.xlsx$/);
    expect([...(await readSheets(saved[0]!.file)).keys()]).toEqual(["sales", "Groups"]);
    expect([dialog(), said()]).toEqual([null, "Export finished"]);
    expect(document.activeElement).toBe(main());
  });

  it("CSV has the mark for Excel; the text of a status or its code", async () => {
    const { press, pick, on, dialog, show } = await open({ ...EXCEL, totals: true });
    await show();
    await pick("CSV");
    expect(on()).toEqual(["CSV", "Rows"]);
    expect(dialog().textContent).toContain("only in Excel");
    expect(dialog().querySelector("pre")!.textContent).toMatch(
      /^Id,Channel,Revenue,Currency\r?\n1,Web shop,/,
    );
    await click(dialog().querySelector(".as-export-dialog-more"));
    const select = dialog().querySelector<HTMLSelectElement>("select")!;
    expect([...select.options].map(({ text }) => text)).toEqual(["Text", "Code", "Text and code"]);
    select.value = "raw";
    select.dispatchEvent(new Event("change", { bubbles: true }));
    await settle();
    expect(dialog().querySelector("pre")!.textContent).toMatch(/\n1,web,/);
    await press("Export");
    await vi.waitFor(() => expect(saved).toHaveLength(1));
    const bytes = new Uint8Array(await saved[0]!.file.arrayBuffer());
    expect(Array.from(bytes.slice(0, 3))).toEqual([0xef, 0xbb, 0xbf]);
    expect(await saved[0]!.file.text()).toMatch(/\n1,web,/);
  });

  it("leaves a column out, and remembers the choice but not that", async () => {
    const { press, pick, on, show, dialog } = await open();
    await show();
    await click(dialog().querySelector(".as-export-dialog-more"));
    await pick("Channel");
    await pick("A sheet with the filters");
    await press("Export");
    await vi.waitFor(() => expect(saved).toHaveLength(1));
    const sheets = await readSheets(saved[0]!.file);
    expect(sheets.get("sales")![0]!.cells).toEqual(["Id", "Revenue", "Currency"]);
    await settle();
    await show();
    expect(on()).toEqual(["Excel", "Rows", "A sheet with the filters"]);
    expect(dialog().textContent).toContain("These are your settings from last time.");
    expect(dialog().querySelector(".as-export-dialog-more")!.textContent).toBe("3 of 3");
    await press("Back to the usual ones");
    expect(on()).toEqual(["Excel", "Rows"]);
    expect(dialog().textContent).not.toContain("last time");
  });

  it("Enter on a choice exports", async () => {
    const { dialog, show } = await open();
    await show();
    pressKey(dialog().querySelector("input")!, "Enter");
    await vi.waitFor(() => expect(saved).toHaveLength(1));
  });

  it("can be hidden while it runs; the button tells how far it is, and opens it again", async () => {
    const { server, press, main, dialog, show, said } = await open({
      ...EXCEL,
      format: "csv",
      pageSize: 6,
    });
    const signals = holdPages(server);
    await show();
    await press("Export");
    await vi.waitFor(() =>
      expect(dialog().querySelector("[role=progressbar]")!.getAttribute("aria-valuetext")).toBe(
        "6 of 50,000 rows",
      ),
    );
    await press("Hide");
    expect(dialog()).toBeNull();
    expect([main().textContent, said()]).toEqual(["6 of 50,000 rows", "Export is running"]);
    expect(signals.some((signal) => signal.aborted)).toBe(false);
    await show();
    await press("Cancel the export");
    expect(signals.every((signal) => signal.aborted)).toBe(true);
    expect(dialog().querySelector("[role=progressbar]")).toBeNull();
    expect(document.activeElement?.textContent).toBe("Export");
    expect(saved).toHaveLength(0);
  });

  it("an error leads back to the settings", async () => {
    const onError = vi.fn();
    const { server, press, pick, on, dialog, show } = await open({ ...EXCEL, onError });
    await show();
    await pick("A sheet with the filters");
    server.pages.mockRejectedValueOnce(new Error("no connection"));
    await press("Export");
    await vi.waitFor(() => expect(onError).toHaveBeenCalledOnce());
    await settle();
    expect(dialog().querySelector("[role=alert]")!.textContent).toContain("nothing was saved");
    expect(on()).toEqual(["Excel", "Rows", "A sheet with the filters"]);
    await press("Export");
    await vi.waitFor(() => expect(saved).toHaveLength(1));
  });

  it("gives the choice as data, and takes it", async () => {
    const server = await salesServer();
    const changes: (ExportSettings | undefined)[] = [];
    function Page() {
      const [choice, setChoice] = useState<ExportSettings | undefined>({ filters: true });
      return (
        <AsTableRoot url={server.url} clientFactory={server.clientFactory}>
          <AsExportButton
            {...EXCEL}
            choice={choice}
            onChoiceChange={(next) => {
              changes.push(next);
              setChoice(next);
            }}
          />
        </AsTableRoot>
      );
    }
    const { container } = await render(<Page />);
    await vi.waitFor(() => expect(server.pages).toHaveBeenCalled());
    await settle();
    const main = container.querySelector(".as-export-button-btn");
    const dialog = () => document.querySelector<HTMLElement>("[role=dialog]")!;
    await click(main);
    await vi.waitFor(() => expect(dialog()).toBeTruthy());
    await click(button(dialog(), "Export"));
    await vi.waitFor(() => expect(saved).toHaveLength(1));
    expect(changes).toEqual([
      { format: "xlsx", content: "rows", totals: false, filters: true, values: {} },
    ]);
    await settle();
    await click(main);
    await vi.waitFor(() => expect(dialog()).toBeTruthy());
    await click(button(dialog(), "Back to the usual ones"));
    expect(changes.at(-1)).toBeUndefined();
  });

  it("`controls` replace the dialog, or leave it out", async () => {
    const own = await open(
      { filename: "sales" },
      {
        controls: {
          exportDialog: ({ exporter, ...others }) => (
            <button
              type="button"
              data-props={Object.keys(others).join()}
              onClick={() => void exporter.run({ filename: "mine" })}
            >
              Mine
            </button>
          ),
        },
      },
    );
    await click(own.main());
    const mine = button(own.container, "Mine");
    expect(mine.dataset.props).toBe("choice,onChoiceChange");
    await click(mine);
    await vi.waitFor(() => expect(saved.map(({ name }) => name)).toEqual(["mine.csv"]));
    own.unmount();
    const { main } = await open({ filename: "sales" }, { controls: { exportDialog: null } });
    expect(main().getAttribute("aria-haspopup")).toBeNull();
    await click(main());
    await vi.waitFor(() =>
      expect(saved.map(({ name }) => name)).toEqual(["mine.csv", "sales.csv"]),
    );
  });
});
