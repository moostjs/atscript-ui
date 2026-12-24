import {
  Activity,
  lazy,
  startTransition,
  StrictMode,
  Suspense,
  useEffect,
  useLayoutEffect,
  useState,
  type ReactNode,
} from "react";
import { createRoot, hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  AsFilters,
  AsTable,
  AsTableRoot,
  useTableContext,
  useTableState,
  type ColumnDef,
} from "../index";
import { settle } from "./helpers";
import { products, server } from "./server";

// A page mounts its tables with a plain `root.render`: React runs the effects of that later, in
// another task than the render. `render` of the other specs mounts in `flushSync`, which hides it.
// A client that gathers the calls of one task (OData's `$batch`) shows which calls go out together.

/** The calls, by the browser task they were made in. */
let tasks: string[][] = [];
let open: string[] | undefined;
function call(name: string): void {
  if (!open) {
    tasks.push((open = []));
    let steps = 0;
    // The microtasks of a task run one after the other, before anything else.
    const next = () => (++steps < 500 ? queueMicrotask(next) : (open = undefined));
    next();
  }
  open.push(name);
}

let unmount = () => {};
beforeEach(() => void (tasks = []));
afterEach(() => {
  unmount();
  document.body.innerHTML = "";
});

/** A part of a page that asks for something once it knows the table's columns, as a list of codes. */
function Codes({ of = "codes" }: { of?: string }) {
  const isKnown = useTableState((state) => !!state.tableDef);
  useEffect(() => {
    if (isKnown) call(of);
  }, [isKnown, of]);
  return <output>{isKnown ? "known" : "unknown"}</output>;
}

/** `isReady`: `/meta` is there without a request. */
function api(isReady: boolean) {
  const { url, meta, pages } = server(products(9));
  const client = {
    meta: async () => {
      if (!isReady) {
        call("meta");
        await new Promise((resolve) => setTimeout(resolve, 5));
      }
      return meta();
    },
    pages: (...args: Parameters<typeof pages>) => {
      call("rows");
      return pages(...args);
    },
  };
  return { url, clientFactory: (() => client) as never };
}

const COLUMNS = [{ path: "name", label: "Name", type: "text" }] as unknown as ColumnDef[];

const MOUNTS: Record<string, (page: ReactNode) => ReactNode> = {
  "a plain render": (page) => page,
  StrictMode: (page) => <StrictMode>{page}</StrictMode>,
  "shown later": (page) => <Later update={(show) => show()}>{page}</Later>,
  "shown later, in a transition": (page) => <Later update={startTransition}>{page}</Later>,
  "a lazy part of the page": (page) => {
    const Lazy = lazy(async () => {
      await new Promise((resolve) => setTimeout(resolve, 5));
      return { default: () => page };
    });
    return (
      <Suspense fallback="…">
        <Lazy />
      </Suspense>
    );
  },
};

function Later({ children, update }: { children: ReactNode; update: (show: () => void) => void }) {
  const [isShown, setShown] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => update(() => setShown(true)), 5);
    return () => clearTimeout(timer);
  }, [update]);
  return isShown && children;
}

function mount(page: ReactNode) {
  const container = document.body.appendChild(document.createElement("div"));
  const root = createRoot(container);
  unmount = () => root.unmount();
  root.render(page);
  return { container, render: (next: ReactNode) => root.render(next) };
}
/** The rows are there, and nothing else is on its way. React shows a lazy part after a while. */
async function loaded(container: HTMLElement) {
  await vi.waitFor(() => expect(container.textContent).toContain("Product 1"));
  await new Promise((resolve) => setTimeout(resolve, 30));
  await settle();
}

describe.each(Object.keys(MOUNTS))("%s", (how) => {
  it.each([
    ["is there", true],
    ["has to come", false],
  ])("the calls of a table and its parts go out in one task: /meta %s", async (_, isReady) => {
    const table = (
      <AsTableRoot {...api(isReady)}>
        <Codes />
        <AsFilters />
        <AsTable />
        <Codes of="more" />
      </AsTableRoot>
    );
    const { container } = mount(MOUNTS[how]!(table));
    await loaded(container);
    const all = tasks.map((calls) => calls.toSorted());
    expect(all).toEqual([...(isReady ? [] : [["meta"]]), ["codes", "more", "rows"]]);
  });
});

// Of a hidden <Activity> the table stops, and starts again with it.
it("a table that was hidden first asks when it is shown, in one task", async () => {
  const page = (mode: "visible" | "hidden") => (
    <Activity mode={mode}>
      <AsTableRoot {...api(true)}>
        <AsTable />
        <Codes />
      </AsTableRoot>
    </Activity>
  );
  const { container, render } = mount(page("hidden"));
  await new Promise((resolve) => setTimeout(resolve, 30));
  expect(tasks).toEqual([]);
  render(page("visible"));
  await loaded(container);
  expect(tasks.map((calls) => calls.toSorted())).toEqual([["codes", "rows"]]);
});

it("a table shown again, whose /meta is kept, asks in one task too", async () => {
  const given = api(false);
  const page = (
    <AsTableRoot {...given}>
      <AsTable />
      <Codes />
    </AsTableRoot>
  );
  const { container, render } = mount(page);
  await loaded(container);
  tasks.length = 0;
  render(false);
  await settle();
  expect(container.textContent).toBe("");
  render(<div>{page}</div>);
  await loaded(container);
  expect(tasks.map((calls) => calls.toSorted())).toEqual([["codes", "rows"]]);
});

it("the parts of a table with rows of the app know it when they are on the page", async () => {
  const { container } = mount(
    <AsTableRoot rows={products(2)} columns={COLUMNS}>
      <Codes />
      <AsTable />
    </AsTableRoot>,
  );
  await loaded(container);
  expect(container.querySelector("output")!.textContent).toBe("known");
});

it("the page of a server asks in one task when it is taken over", async () => {
  const page = (
    <AsTableRoot {...api(true)}>
      <Codes />
      <AsTable />
    </AsTableRoot>
  );
  const container = document.body.appendChild(document.createElement("div"));
  container.innerHTML = renderToString(page);
  const errors: unknown[] = [];
  const root = hydrateRoot(container, page, {
    onRecoverableError: (error) => void errors.push(error),
  });
  unmount = () => root.unmount();
  await loaded(container);
  expect(errors).toEqual([]);
  expect(tasks.map((calls) => calls.toSorted())).toEqual([["codes", "rows"]]);
});

// A layout effect comes before the table's start: what it does is part of the first request.
it.each(["layout effect", "effect"])("an %s of a part may use the table at once", async (when) => {
  const { url, meta, pages } = server(products(9));
  const useMounted = when === "effect" ? useEffect : useLayoutEffect;
  function Search() {
    const table = useTableContext();
    useMounted(() => {
      table.set({ searchTerm: "Product 1" });
      table.query();
    }, [table]);
    return null;
  }
  const { container } = mount(
    <StrictMode>
      <AsTableRoot url={url} clientFactory={(() => ({ meta, pages })) as never}>
        <Search />
        <AsTable />
      </AsTableRoot>
    </StrictMode>,
  );
  await loaded(container);
  expect(pages).toHaveBeenCalledTimes(1);
  expect(JSON.stringify(pages.mock.calls[0]![0])).toContain("Product 1");
});
