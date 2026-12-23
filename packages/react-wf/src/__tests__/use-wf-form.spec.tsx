import { Activity, StrictMode, useEffect } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AsWfRoot, useWfForm, useWfFormContext, type UseWfFormOptions } from "../index";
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
  return (
    <>
      <output>
        {wf.expired ? "expired" : wf.finished ? "finished" : (wf.formDef?.fields.length ?? "-")}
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
        const { expired, restart } = wf;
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

  it("a server render starts nothing", () => {
    const { requests, fetch } = server(step(LoginForm));
    renderToString(<Probe path="/wf" name="login" fetch={fetch} />);
    expect(requests).toEqual([]);
  });

  it("says which action the step has, to a component inside a root", async () => {
    const { requests, fetch } = server(step(DataActionForm), finish());
    function Save() {
      const wf = useWfFormContext();
      if (!wf.supportsAction("saveDraft")) return wf.finished ? "done" : null;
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
