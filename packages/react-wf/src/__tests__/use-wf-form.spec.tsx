import { Activity, Fragment, StrictMode, useEffect } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  AsWfRoot,
  useWfForm,
  useWfFormContext,
  useWfFormState,
  type AsWfFormHandle,
  type UseWfFormOptions,
} from "../index";
import { DataActionForm } from "./fixtures/action-form.as";
import { LoginForm } from "./fixtures/login-form.as";
import { button, click, finish, gone, render, server, settle, step } from "./helpers";

afterEach(() => {
  vi.restoreAllMocks();
  sessionStorage.clear();
  history.replaceState(null, "", "/");
});

function Probe(options: UseWfFormOptions) {
  const wf = useWfForm(options);
  const { expired, finished, formDef } = useWfFormState(undefined, wf);
  return (
    <>
      <output>
        {expired ? "expired" : finished ? "finished" : (formDef?.fields.length ?? "-")}
      </output>
      <button onClick={wf.restart}>Again</button>
    </>
  );
}

describe("useWfForm", () => {
  it("sends one start, also in StrictMode: a link can be used once", async () => {
    const { requests, fetch } = server(step(LoginForm));
    const { container } = await render(
      <StrictMode>
        <Probe path="/wf" name="login" initialToken="link" fetch={fetch} />
      </StrictMode>,
    );
    expect(requests.map(({ body }) => body)).toEqual([{ wfid: "login", wfs: "link" }]);
    expect(requests[0]!.init.signal!.aborted).toBe(false);
    expect(container.querySelector("output")!.textContent).toBe("2");
  });

  // WHY: the server has taken the run out of its store for the first request, and refuses a second.
  it.each([false, true])(
    "a form replaced by another at once goes on with the request of the first (StrictMode: %s)",
    async (isStrict) => {
      const { requests, fetch: answer } = server(step(LoginForm));
      let release!: () => void;
      const slow = new Promise<void>((resolve) => (release = resolve));
      const fetch = (async (url: string, init: RequestInit) => {
        const res = await answer(url, init);
        await slow;
        return res;
      }) as unknown as typeof globalThis.fetch;
      const Mode = isStrict ? StrictMode : Fragment;
      const page = (key: string) => (
        <Mode>
          <Probe key={key} path="/wf" name="login" initialToken="link" fetch={fetch} />
        </Mode>
      );
      const { container, rerender } = await render(page("a"));
      await rerender(page("b"));
      await settle();
      expect(requests).toHaveLength(1);
      expect(requests[0]!.init.signal!.aborted).toBe(false);
      release();
      await settle();
      expect(container.querySelector("output")!.textContent).toBe("2");
    },
  );

  it("hidden and shown again it goes on with its run", async () => {
    const { requests, fetch } = server(step(LoginForm));
    const page = (mode: "visible" | "hidden") => (
      <Activity mode={mode}>
        <Probe path="/wf" name="login" fetch={fetch} />
      </Activity>
    );
    const { rerender } = await render(page("visible"));
    await rerender(page("hidden"));
    await rerender(page("visible"));
    expect(requests).toHaveLength(1);
  });

  it("aborts its request when it leaves the page", async () => {
    let signal: AbortSignal | undefined;
    const fetch = ((_: string, init: RequestInit) => {
      signal = init.signal!;
      return new Promise(() => {});
    }) as unknown as typeof globalThis.fetch;
    const { unmount } = await render(<Probe path="/wf" name="login" fetch={fetch} />);
    expect(signal!.aborted).toBe(false);
    unmount();
    await settle();
    expect(signal!.aborted).toBe(true);
  });

  it("other options start nothing; the next request and the callbacks are the latest", async () => {
    const { requests, fetch } = server(step(LoginForm), finish());
    const first = vi.fn();
    const last = vi.fn();
    let send: () => Promise<void>;
    function Sender(options: UseWfFormOptions) {
      const wf = useWfForm(options);
      useEffect(() => {
        send = () => wf.submit({});
      });
      return null;
    }
    const page = (key: string, onFinished: () => void) => (
      <Sender
        path={`/wf/${key}`}
        name="login"
        fetch={(...args) => fetch(...args)}
        fetchOptions={{ headers: { "x-key": key } }}
        onFinished={onFinished}
      />
    );
    const { rerender } = await render(page("1", first));
    for (let i = 0; i < 3; i++) await rerender(page("2", last));
    expect(requests).toHaveLength(1);
    await send!();
    await settle();
    expect(requests.map(({ url }) => url)).toEqual(["/wf/1", "/wf/2"]);
    expect((requests[1]!.init.headers as Record<string, string>)["x-key"]).toBe("2");
    expect(first).not.toHaveBeenCalled();
    expect(last).toHaveBeenCalledTimes(1);
  });

  it("`restart` as a handler sends the options' input, not the event", async () => {
    const { requests, fetch } = server(gone, step(LoginForm));
    const { container } = await render(
      <Probe path="/wf" name="login" input={{ plan: "a" }} fetch={fetch} />,
    );
    expect(container.querySelector("output")!.textContent).toBe("expired");
    await click(button(container, "Again"));
    expect(requests[1]!.body).toEqual({ wfid: "login", input: { formData: { plan: "a" } } });
    expect(container.querySelector("output")!.textContent).toBe("2");
  });

  // WHY: an app that restarts whenever the run is dead must not ask a refusing server without end.
  it.each([false, true])(
    "an effect that restarts an expired run ends (StrictMode: %s)",
    async (strict) => {
      const { requests, fetch } = server(step(LoginForm), gone);
      let send: () => Promise<void>;
      function Restarting() {
        const wf = useWfForm({ path: "/wf", name: "login", initialToken: "link", fetch });
        const { restart } = wf;
        const expired = useWfFormState((state) => state.expired, wf);
        useEffect(() => {
          if (expired) void restart();
        }, [expired, restart]);
        useEffect(() => {
          send = () => wf.submit({});
        });
        return expired ? "expired" : null;
      }
      const { container } = await render(
        strict ? (
          <StrictMode>
            <Restarting />
          </StrictMode>
        ) : (
          <Restarting />
        ),
      );
      await send!();
      for (let i = 0; i < 5; i++) await settle();
      expect(requests.slice(2).map(({ body }) => body.wfs)).toEqual(["link", undefined]);
      expect(container.textContent).toBe("expired");
    },
  );

  it("returns one handle for good, and what it shows renders those who read it alone", async () => {
    const { fetch } = server(step(LoginForm), finish({ data: 1 }));
    const note = vi.fn<(what: string, wf?: AsWfFormHandle) => void>();
    const count = (what: string) => note.mock.calls.filter(([one]) => one === what).length;
    const Loading = () => {
      note("loading");
      return useWfFormState((state) => state.loading) ? "wait " : "";
    };
    function Page() {
      const wf = useWfForm({ path: "/wf", name: "login", fetch });
      note("page", wf);
      return (
        <AsWfRoot wf={wf}>
          <Loading />
          <AsWfRoot wf={wf}>
            {({ formKey, finished, wf: same }) => {
              note("all", same);
              return finished ? "done" : `step ${formKey}`;
            }}
          </AsWfRoot>
        </AsWfRoot>
      );
    }
    const { container } = await render(<Page />);
    const wf = note.mock.calls[0]![1]!;
    expect(container.textContent).toBe("step 1");
    expect(wf.getState().formDef?.fields).toHaveLength(2);
    const before = [count("page"), count("loading")];
    void wf.submit({});
    await settle();
    expect(container.textContent).toBe("done");
    expect(wf.getState().finishedPayload?.data).toBe(1);
    expect([count("page"), count("loading") - 2]).toEqual(before);
    expect(new Set(note.mock.calls.map(([, handle]) => handle))).toEqual(new Set([undefined, wf]));
  });

  it("a server render starts nothing", () => {
    const { requests, fetch } = server(step(LoginForm));
    renderToString(<Probe path="/wf" name="login" fetch={fetch} />);
    expect(requests).toEqual([]);
  });

  it("says which action the step has, to a component inside a root", async () => {
    const { requests, fetch } = server(step(DataActionForm), finish());
    function Save() {
      const wf = useWfFormContext();
      const canSave = useWfFormState((state) => state.supportsAction("saveDraft"));
      const finished = useWfFormState((state) => state.finished);
      if (!canSave) return finished ? "done" : null;
      return (
        <button onClick={() => void wf.dispatchAction("saveDraft", { username: "ann" })}>
          Save
        </button>
      );
    }
    const { container } = await render(
      <AsWfRoot path="/wf" name="draft" fetch={fetch}>
        <Save />
      </AsWfRoot>,
    );
    await click(button(container, "Save"));
    expect(requests[1]!.body.input).toEqual({ action: "saveDraft", formData: { username: "ann" } });
    expect(container.textContent).toBe("done");
  });
});

describe("a link in the address, with `persistToken`", () => {
  const errors = () => vi.spyOn(console, "error").mockImplementation(() => {});

  it("without a name for the page or a way to drop the link: an error for each", async () => {
    const said = errors();
    history.replaceState(null, "", "/invite/abc");
    const { fetch } = server(step(LoginForm));
    await render(
      <Probe path="/wf" name="invite" initialToken="abc" persistToken="session" fetch={fetch} />,
    );
    const texts = said.mock.calls.map(([text]) => text as string);
    expect(texts).toHaveLength(2);
    expect(texts[0]).toContain('persistTokenKey: "wf:invite"');
    expect(texts[1]).toContain("onLinkUsed");
  });

  // WHY: the core takes `?wfs=` out of the address behind the router, which then brings it back.
  it.each([
    ["given as `initialToken`", { initialToken: "abc" }],
    ["read from the address", { tokenTransport: "query" }],
  ] as const)("a link in the query, %s: an error without `onLinkUsed`", async (_, how) => {
    const said = errors();
    history.replaceState(null, "", "/invite?wfs=abc");
    const { requests, fetch } = server(step(LoginForm));
    const options = { path: "/wf", name: "invite", persistToken: "session", fetch } as const;
    await render(<Probe {...options} {...how} />);
    expect(requests[0]!.body.wfs).toBe("abc");
    expect(said).toHaveBeenCalledTimes(1);
    expect(said.mock.calls[0]![0]).toContain("onLinkUsed");
  });

  it("with both it drops the link once, and a reload resumes the run", async () => {
    const said = errors();
    history.replaceState(null, "", "/invite/abc");
    const onLinkUsed = vi.fn(() => history.replaceState(null, "", "/invite"));
    const { requests, fetch } = server(step(LoginForm, { token: "run" }));
    const options = { path: "/wf", name: "invite", fetch, onLinkUsed } as const;
    const kept = { persistToken: "session", persistTokenKey: "wf:invite" } as const;
    const { unmount } = await render(
      <StrictMode>
        <Probe {...options} {...kept} initialToken="abc" />
      </StrictMode>,
    );
    expect(onLinkUsed).toHaveBeenCalledTimes(1);
    unmount();
    await render(<Probe {...options} {...kept} />);
    expect(requests.map(({ body }) => body.wfs)).toEqual(["abc", "run"]);
    expect(said).not.toHaveBeenCalled();
  });
});
