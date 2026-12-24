import { Activity, StrictMode, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { createMemoryRouter, Link, RouterProvider, useLocation, useNavigate } from "react-router";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AsWfFinish, useWfFinish, type WfFinished } from "../index";
import { click, render, settle } from "./helpers";

const redirectTo = (target: string): WfFinished => ({
  finished: true,
  next: { trigger: "immediate", action: { type: "redirect", target } },
});
const redirect = redirectTo("/home");

/** The end of a workflow with markup of the app; its `navigate` comes from the page around it. */
function End({ payload, navigate }: { payload: WfFinished; navigate: (url: string) => void }) {
  useWfFinish({ payload, navigate });
  return <p>The end</p>;
}

/** An app at the page that shows the end from its first render on, and what it goes to. */
function app(around: (end: ReactNode) => ReactNode = (end) => end, payload = redirect) {
  const went = vi.fn();
  function Page() {
    const navigate = useNavigate();
    return around(
      <End
        payload={payload}
        navigate={(url) => {
          went(url);
          void navigate(url);
        }}
      />,
    );
  }
  const router = createMemoryRouter(
    [
      { path: "/", element: <Link to="/end">Go</Link> },
      { path: "/end", element: <Page /> },
      { path: "/home", element: <p>Home</p> },
    ],
    { initialEntries: ["/end"] },
  );
  return { went, router };
}

// WHY: the redirect ran in the layout effect of the finish, before that of the `useNavigate` in
// the page around it. React Router did nothing, the action counted as done, and the page stayed.
describe("an immediate redirect with the `navigate` of React Router", () => {
  it.each([
    ["", (node: ReactNode) => node],
    [", in StrictMode", (node: ReactNode) => <StrictMode>{node}</StrictMode>],
  ])("goes there once%s", async (_, wrap) => {
    const { went, router } = app();
    const { container } = await render(wrap(<RouterProvider router={router} />));
    expect(container.textContent).toBe("Home");
    expect(went.mock.calls).toEqual([["/home"]]);
    // Back at the end, that is another visit.
    await router.navigate("/");
    await settle();
    await click(container.querySelector("a"));
    expect(container.textContent).toBe("Home");
    expect(went).toHaveBeenCalledTimes(2);
  });

  it("waits while it is hidden, and goes once when it shows", async () => {
    function Shown({ children }: { children: ReactNode }) {
      const { search } = useLocation();
      return <Activity mode={search ? "visible" : "hidden"}>{children}</Activity>;
    }
    const { went, router } = app((end) => <Shown>{end}</Shown>);
    await render(<RouterProvider router={router} />);
    expect(went).not.toHaveBeenCalled();
    await router.navigate("/end?shown");
    await settle();
    expect(went.mock.calls).toEqual([["/home"]]);
    expect(router.state.location.pathname).toBe("/home");
  });

  // The server has ended the run there: Vue, which redirects as the screen mounts, does the same.
  it("goes there also when the screen leaves at once", async () => {
    const { went, router } = app();
    const root = createRoot(document.createElement("div"));
    flushSync(() => root.render(<RouterProvider router={router} />));
    flushSync(() => root.unmount());
    await settle();
    expect(went.mock.calls).toEqual([["/home"]]);
    expect(router.state.location.pathname).toBe("/home");
  });
});

describe("where a redirect goes", () => {
  afterEach(() => void vi.restoreAllMocks());
  const loaded = () => vi.spyOn(window.location, "assign").mockImplementation(() => {});

  // WHY: React Router throws for the address of a sign-in provider, or finds no page for one
  // behind the app's own host, and the user was stuck.
  it.each([
    ["another host", "https://idp.example/authorize"],
    ["the app's own host", `${window.location.origin}/idp/authorize`],
  ])("a full address of %s is loaded by the browser, without the router", async (_, target) => {
    const assign = loaded();
    const { went, router } = app((end) => end, redirectTo(target));
    await render(<RouterProvider router={router} />);
    expect(assign.mock.calls).toEqual([[target]]);
    expect(went).not.toHaveBeenCalled();
    expect(router.state.location.pathname).toBe("/end");
  });

  it("a `navigate` that fails leaves it to the browser", async () => {
    const assign = loaded();
    const said = vi.spyOn(console, "error").mockImplementation(() => {});
    const navigate = () => Promise.reject(new Error("a chunk is missing"));
    await render(<AsWfFinish payload={redirect} navigate={navigate} />);
    expect(assign.mock.calls).toEqual([["/home"]]);
    expect(said).toHaveBeenCalledOnce();
  });

  it("a server render goes nowhere", () => {
    const assign = loaded();
    const navigate = vi.fn();
    renderToString(<AsWfFinish payload={redirect} navigate={navigate} />);
    renderToString(<AsWfFinish payload={redirectTo("https://idp.example")} navigate={navigate} />);
    expect(assign).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();
  });
});
