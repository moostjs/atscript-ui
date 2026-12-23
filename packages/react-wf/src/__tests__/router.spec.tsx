import { Activity, StrictMode, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { createMemoryRouter, Link, RouterProvider, useLocation, useNavigate } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { useWfFinish, type WfFinished } from "../index";
import { click, render, settle } from "./helpers";

const redirect: WfFinished = {
  finished: true,
  next: { trigger: "immediate", action: { type: "redirect", target: "/home" } },
};

/** The end of a workflow with markup of the app; its `navigate` comes from the page around it. */
function End({ navigate }: { navigate: (url: string) => void }) {
  useWfFinish({ payload: redirect, navigate });
  return <p>The end</p>;
}

/** An app at the page that shows the end from its first render on, and what it goes to. */
function app(around: (end: ReactNode) => ReactNode = (end) => end) {
  const went = vi.fn();
  function Page() {
    const navigate = useNavigate();
    return around(
      <End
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
