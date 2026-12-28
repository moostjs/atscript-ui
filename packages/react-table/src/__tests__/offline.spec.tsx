import type { ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { noAnswer, setBrowserOnline } from "../../../ui-core/src/__tests__/dom-helpers";
import {
  AsAnalyticalTable,
  AsChart,
  AsExportButton,
  AsKpis,
  AsTable,
  AsTableRoot,
  AsWindowTable,
  useNetworkStatus,
  useTable,
  useTableOfflineNote,
  type AsTableHandle,
} from "../index";
import { click, render, settle } from "./helpers";
import { salesServer } from "./sales";

const NOTE = /^Offline, data from \d{1,2}:\d\d\s[AP]M$/u;
let api: Awaited<ReturnType<typeof salesServer>>;
let read: ReturnType<(typeof api)["pages"]["getMockImplementation"]>;
let readMeta: ReturnType<(typeof api)["meta"]["getMockImplementation"]>;
beforeEach(async () => {
  api = await salesServer();
  read = api.pages.getMockImplementation();
  readMeta = api.meta.getMockImplementation();
});
afterEach(async () => {
  setBrowserOnline(true);
  await settle();
});

/** Nothing answers any more, and the browser says so. */
async function lose() {
  api.gate.fail(noAnswer());
  api.pages.mockRejectedValue(noAnswer());
  api.meta.mockRejectedValue(noAnswer());
  setBrowserOnline(false);
  await settle();
}
function answerAgain() {
  api.gate.fail(null);
  api.pages.mockImplementation(read!);
  api.meta.mockImplementation(readMeta!);
}
async function find() {
  answerAgain();
  setBrowserOnline(true);
  await settle();
  await settle();
}

async function open(children: ReactNode) {
  let table!: AsTableHandle;
  function Page() {
    table = useTable({
      url: api.url,
      clientFactory: api.clientFactory,
      defaultGrouping: { by: ["country"], totals: [{ fn: "sum", field: "revenue" }] },
    });
    return <AsTableRoot table={table}>{children}</AsTableRoot>;
  }
  const { container } = await render(<Page />);
  await vi.waitFor(() => expect(table.getState().loadingMetadata).toBe(false));
  await settle();
  await settle();
  const refresh = async () => {
    table.query();
    await settle();
    await settle();
  };
  const filter = async (value: string) => {
    table.setFieldFilter("channel", [{ type: "eq", value: [value] }]);
    await settle();
    await refresh();
  };
  const notes = () => container.querySelectorAll(".as-offline-note");
  const missing = () => container.textContent!.split("Not available offline").length - 1;
  const text = (selector: string) => container.querySelector(selector)!.textContent!;
  return { container, table, refresh, filter, notes, missing, text };
}
const ALL = (
  <>
    <AsTable />
    <AsAnalyticalTable />
    <AsChart by="country" total="revenue" />
    <AsKpis tiles={[{ total: "revenue" }]} compare={false} />
  </>
);

describe("without a network", () => {
  it("rows, groups, a chart and tiles stay; the tiles say it for all, and a screen reader hears it", async () => {
    const { container, refresh, notes, text } = await open(ALL);
    const shown = () =>
      [".as-table tbody", ".as-analytical-table tbody", ".as-kpis .as-kpi"].map(text);
    const before = shown();
    expect(notes()).toHaveLength(0);
    await lose();
    await refresh();
    expect(shown()).toEqual(before);
    expect(notes()).toHaveLength(1);
    expect(text(".as-kpis .as-offline-note [role=status]")).toMatch(NOTE);
    expect(container.querySelector("[role=alert]")).toBeNull();
    await find();
    expect(notes()).toHaveLength(0);
  });

  it("a filter that was never loaded: each part says that it is not available, and it stays", async () => {
    const { table, filter, notes, missing } = await open(ALL);
    await lose();
    await filter("web");
    expect([missing(), notes().length]).toEqual([4, 0]);
    expect(Object.keys(table.getState().filters)).toEqual(["channel"]);
    api.aggregate.mockClear();
    api.pages.mockClear();
    await find();
    expect([missing(), notes().length, api.pages.mock.calls.length]).toEqual([0, 0, 1]);
    const asked = api.aggregate.mock.calls.map(([query]) => JSON.stringify(query));
    expect(new Set(asked).size).toBe(asked.length);
  });

  it("the window table has the note above its rows, and keeps them", async () => {
    const { refresh, notes, text } = await open(<AsWindowTable />);
    await lose();
    await refresh();
    expect(notes()).toHaveLength(1);
    expect(text(".as-window-table-above")).toContain("Offline, data from");
  });

  it("the button in the note asks at once: no answer, and then a pause of its own", async () => {
    const { container, refresh, text } = await open(ALL);
    await lose();
    await refresh();
    const button = container.querySelector<HTMLElement>(".as-offline-note button")!;
    expect([button.textContent, button.getAttribute("aria-disabled")]).toEqual(["Try now", null]);
    api.meta.mockClear();
    await click(button);
    await click(button);
    await settle();
    expect(api.meta).toHaveBeenCalledOnce();
    expect([button.textContent, button.getAttribute("aria-disabled")]).toEqual([
      "No answer yet",
      "true",
    ]);
    expect(text(".as-offline-note [role=status]")).toBe("No answer yet");
  });

  it.each([
    ["the rows", <AsTable />, ".as-table-outer-wrap"],
    ["the key figures", <AsKpis tiles={[{ total: "revenue" }]} compare={false} />, ".as-kpis"],
  ])("the server is there: all is back, and the focus stays at %s", async (_, inside, part) => {
    const { container, refresh, notes } = await open(inside);
    await lose();
    await refresh();
    // The browser still says that there is no network.
    answerAgain();
    const button = container.querySelector<HTMLElement>(".as-offline-note button")!;
    button.focus();
    await click(button);
    await settle();
    expect(notes()).toHaveLength(0);
    expect(document.activeElement!.closest(part)).not.toBeNull();
  });

  it("own markup has a button with useNetworkStatus()", async () => {
    const Own = () => {
      const { online, retry, retryNow } = useNetworkStatus();
      return <button className="own" onClick={retryNow}>{`${online} ${retry}`}</button>;
    };
    const { container, refresh, text } = await open(
      <>
        <Own />
        <AsTable />
      </>,
    );
    await lose();
    await refresh();
    expect(text(".own")).toBe("false ready");
    await click(container.querySelector<HTMLElement>(".own")!);
    await settle();
    expect(text(".own")).toBe("false unanswered");
    // One for the page.
    expect(text(".as-offline-note button")).toBe("No answer yet");
  });

  it("own rows get the text from useTableOfflineNote(), and it is there once beside <AsTable>", async () => {
    const Own = () => <p className="own">{useTableOfflineNote()}</p>;
    const alone = await open(<Own />);
    const beside = await open(
      <>
        <Own />
        <AsTable />
      </>,
    );
    await lose();
    await alone.refresh();
    await beside.refresh();
    expect(alone.text(".own")).toMatch(NOTE);
    expect(beside.container.textContent!.match(/Offline, data/gu)).toHaveLength(1);
  });

  it("an export is off with a hint, and does not start", async () => {
    const { container } = await open(<AsExportButton />);
    const button = () => container.querySelector<HTMLElement>(".as-export-button-btn")!;
    expect(button().getAttribute("aria-disabled")).toBeNull();
    await lose();
    expect([button().getAttribute("aria-disabled"), button().title]).toEqual([
      "true",
      "Not possible offline",
    ]);
    await click(button());
    await settle();
    expect(document.querySelector("[role=dialog]")).toBeNull();
    await find();
    expect(button().getAttribute("aria-disabled")).toBeNull();
  });
});

describe("useNetworkStatus()", () => {
  const Status = () => <p className="status">{String(useNetworkStatus().online)}</p>;

  it("follows the browser", async () => {
    const { text } = await open(<Status />);
    expect(text(".status")).toBe("true");
    await lose();
    expect(text(".status")).toBe("false");
    await find();
    expect(text(".status")).toBe("true");
  });

  it("follows the requests of a table while the browser says nothing, but not a single one", async () => {
    const { refresh, text } = await open(<Status />);
    api.pages.mockRejectedValue(noAnswer());
    await refresh();
    expect(text(".status")).toBe("true");
    api.meta.mockRejectedValue(noAnswer());
    await refresh();
    expect(text(".status")).toBe("false");
    api.pages.mockImplementation(read!);
    api.meta.mockImplementation(readMeta!);
    await refresh();
    expect(text(".status")).toBe("true");
  });

  it("is true in a server render, also where the browser says no", () => {
    setBrowserOnline(false);
    expect(renderToString(<Status />)).toContain(">true<");
  });
});

it("while the network is there, a page renders and asks as often as without a watcher", async () => {
  let renders = 0;
  function Counted() {
    const { online } = useNetworkStatus();
    const note = useTableOfflineNote();
    renders++;
    return <p>{`${online}${note}`}</p>;
  }
  const { refresh } = await open(<Counted />);
  const [first, pages, meta] = [renders, api.pages.mock.calls.length, api.meta.mock.calls.length];
  expect(pages).toBe(1);
  await refresh();
  expect([renders, api.pages.mock.calls.length, api.meta.mock.calls.length]).toEqual([
    first,
    pages + 1,
    meta,
  ]);
});

// WHY: tiles and charts only turned pale while they waited, and nothing said why.
describe("a server that is busy", () => {
  const BUSY = "The server is busy, waiting…";
  const refuse = () =>
    api.gate.fail(
      Object.assign(new Error("Busy"), { status: 429, errors: [{ params: { retryAfter: 3 } }] }),
    );

  it("tiles and a chart: the tiles say it for both after two seconds, for a screen reader too", async () => {
    const { container, filter } = await open(
      <>
        <AsChart by="country" total="revenue" />
        <AsKpis tiles={[{ total: "revenue" }]} compare={false} />
      </>,
    );
    const notes = () => container.querySelectorAll(".as-busy-note");
    refuse();
    await filter("web");
    expect(notes()).toHaveLength(0);
    await vi.waitFor(() => expect(notes()).toHaveLength(1), 2500);
    const note = container.querySelector(".as-kpis > .as-busy-note")!;
    const shown = [...note.querySelectorAll("[aria-hidden=true]")].map((one) => one.textContent);
    expect(shown).toEqual(["", BUSY]);
    await settle();
    expect(note.querySelector("[role=status]")!.textContent).toBe(BUSY);
    expect(container.querySelector("[role=alert]")).toBeNull();
    api.gate.fail(null);
    await vi.waitFor(() => expect(notes()).toHaveLength(0), 2500);
  });

  it("with groups on the page: they alone say it", async () => {
    const { container, filter } = await open(ALL);
    refuse();
    await filter("web");
    const note = () => container.querySelector(".as-grouping-bar-note");
    await vi.waitFor(() => expect(note()).not.toBeNull(), 2500);
    expect(note()!.textContent).toBe(BUSY);
    expect(container.querySelectorAll(".as-busy-note")).toHaveLength(0);
    const said = [...container.querySelectorAll("[role=status]")].filter(
      (one) => one.textContent === BUSY,
    );
    expect(said).toHaveLength(1);
    api.gate.fail(null);
    await vi.waitFor(() => expect(note()).toBeNull(), 2500);
  });
});
