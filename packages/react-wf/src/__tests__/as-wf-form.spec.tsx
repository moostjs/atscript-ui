import { StrictMode, useState } from "react";
import { createDefaultTypes } from "@atscript/react-form";
import { AS_UI_MESSAGES } from "@atscript/ui/messages";
import { describe, expect, it, vi } from "vitest";
import {
  AsWfFinish,
  AsWfForm,
  AsWfRoot,
  useWfFinish,
  useWfForm,
  useWfFormState,
  type AsWfFormHandle,
  type AsWfFormOptionsProps,
  type AsWfFormProps,
  type WfFinished,
} from "../index";
import { LoginForm } from "./fixtures/login-form.as";
import { MfaForm } from "./fixtures/mfa-form.as";
import {
  button,
  click,
  finish,
  gone,
  render,
  server,
  settle,
  step,
  type,
  markupOf,
  type Answer,
} from "./helpers";

const types = createDefaultTypes();

async function open(answers: Answer[], props: Partial<AsWfFormProps> = {}) {
  const { requests, fetch } = server(...answers);
  const { container } = await render(
    <StrictMode>
      <AsWfForm {...({ path: "/wf", name: "login", types, fetch, ...props } as AsWfFormProps)} />
    </StrictMode>,
  );
  const input = (name: string) =>
    container.querySelector<HTMLInputElement>(`input[name="${name}"]`)!;
  return {
    container,
    requests,
    input,
    /** Submits; the inert form loses the focus, which happy-dom does not do. */
    submit: async (from?: HTMLElement) => {
      from?.focus();
      container.querySelector("form")!.requestSubmit();
      if (from) (document.activeElement as HTMLElement).blur();
      await settle();
    },
  };
}

const manual = (more: object = {}): WfFinished => ({
  finished: true,
  message: { level: "success", text: "Done" },
  next: {
    trigger: "manual",
    primary: { label: "Continue", action: { type: "redirect", target: "/home" } },
    options: [{ label: "Close", action: { type: "dismiss" } }],
  },
  ...more,
});

describe("the focus in <AsWfForm>", () => {
  it("stays free at the automatic start, also for a failed one", async () => {
    await open([step(LoginForm)]);
    expect(document.activeElement).toBe(document.body);
    await open([gone]);
    expect(document.activeElement).toBe(document.body);
  });

  it("comes back to the field of a refused step, and goes to the first one of a new step", async () => {
    const refused = step(LoginForm, { errors: { password: "Wrong" } });
    const { container, input, submit } = await open([step(LoginForm), refused, step(MfaForm)]);
    const password = input("password");
    await submit(password);
    expect(container.textContent).toContain("Wrong");
    expect(document.activeElement).toBe(password);
    await submit(password);
    expect(document.activeElement).toBe(input("code"));
  });

  it("goes to Start over, and from there to the first field of the new run", async () => {
    const { container, input, submit } = await open([step(LoginForm), gone, gone, step(LoginForm)]);
    await submit(input("username"));
    expect(container.querySelector("form")).toBeNull();
    expect(container.querySelector("[role=alert]")!.textContent).toBe("Gone");
    expect(document.activeElement).toBe(button(container, "Start over"));
    await click(button(container, "Start over"));
    expect(document.activeElement).toBe(button(container, "Start over"));
    await click(button(container, "Start over"));
    expect(document.activeElement).toBe(input("username"));
  });

  it("goes to the primary button of the finish, but is not taken from elsewhere", async () => {
    const answers = [step(LoginForm), { body: manual() as unknown as Record<string, unknown> }];
    const one = await open(answers);
    await one.submit(one.input("username"));
    expect(document.activeElement).toBe(button(one.container, "Continue"));
    const outside = document.body.appendChild(document.createElement("input"));
    const two = await open(answers);
    outside.focus();
    await two.submit();
    expect(document.activeElement).toBe(outside);
  });
});

describe("<AsWfForm>", () => {
  it("a run that waits elsewhere ends the form; the screen says how it goes on, or the outlet's own text", async () => {
    const shown = async (body: Record<string, unknown>) => {
      const onFinished = vi.fn();
      const onError = vi.fn();
      const { container, submit } = await open([step(LoginForm), { body }], {
        onFinished,
        onError,
      });
      await submit();
      expect(onFinished.mock.calls).toEqual([[body]]);
      expect(onError).not.toHaveBeenCalled();
      expect(container.querySelector("form")).toBeNull();
      return container.querySelector(".as-wf-finish")!.textContent;
    };
    expect(await shown({ sent: true })).toBe(AS_UI_MESSAGES.UI_WF_SENT);
    expect(await shown({ sent: true, message: "Look into your inbox" })).toBe(
      "Look into your inbox",
    );
    expect(await shown({ waiting: true })).toBe(AS_UI_MESSAGES.UI_WF_WAITING);
    expect(await shown({ outlet: "awaiting-payment" })).toBe(AS_UI_MESSAGES.UI_WF_WAITING);
    expect(await shown({ outlet: "awaiting-payment", message: "Pay the invoice" })).toBe(
      "Pay the invoice",
    );
  });

  it("tells of what happens, and takes a form made around it", async () => {
    const { fetch } = server(step(LoginForm, { token: "t1" }), finish({ data: 1 }));
    const heard: string[] = [];
    function Page() {
      const wf = useWfForm({
        path: "/wf",
        name: "login",
        fetch,
        onForm: () => heard.push("form"),
        onToken: (token) => heard.push(`token ${token}`),
        onFinished: () => heard.push("finished"),
      });
      return <AsWfForm wf={wf} types={types} onSubmit={() => heard.push("submit")} />;
    }
    const { container } = await render(
      <StrictMode>
        <Page />
      </StrictMode>,
    );
    container.querySelector("form")!.requestSubmit();
    await settle();
    expect(heard).toEqual(["token t1", "form", "submit", "finished", "token undefined"]);
  });

  // WHY: the finish of the run before was still there, and one that says the same is no other one.
  it("a second run that ends as the first did goes to its target too", async () => {
    const done = finish({
      next: { trigger: "immediate", action: { type: "redirect", target: "/home" } },
    });
    const { fetch } = server(step(LoginForm), done, step(LoginForm), done, step(LoginForm));
    const navigate = vi.fn();
    const made = vi.fn<(wf: AsWfFormHandle) => void>();
    function End() {
      // A screen of the app's own that stays on the page.
      useWfFinish({ payload: useWfFormState((state) => state.finishedPayload), navigate });
      return null;
    }
    function Page() {
      const wf = useWfForm({ path: "/wf", name: "login", fetch });
      made(wf);
      return (
        <AsWfRoot wf={wf}>
          <End />
        </AsWfRoot>
      );
    }
    await render(<Page />);
    const wf = made.mock.calls[0]![0];
    for (let runs = 1; runs <= 2; runs++) {
      await wf.submit({});
      await settle();
      expect(navigate).toHaveBeenCalledTimes(runs);
      await wf.restart();
      await settle();
      expect(wf.getState().finishedPayload).toBeNull();
    }
  });

  // WHY: `start()` kept the last finish, and one that says the same is no other one.
  it.each(["start", "restart"] as const)(
    "a run that is over with its first answer goes to its target again after `%s()`",
    async (again) => {
      const { fetch } = server(
        finish({ next: { trigger: "immediate", action: { type: "redirect", target: "/home" } } }),
      );
      const navigate = vi.fn();
      const made = vi.fn<(wf: AsWfFormHandle) => void>();
      function Page() {
        const wf = useWfForm({ path: "/wf", name: "login", fetch });
        made(wf);
        useWfFinish({ payload: useWfFormState((state) => state.finishedPayload, wf), navigate });
        return null;
      }
      await render(<Page />);
      expect(navigate).toHaveBeenCalledTimes(1);
      await made.mock.calls[0]![0][again]();
      await settle();
      expect(navigate).toHaveBeenCalledTimes(2);
    },
  );

  it("has render props for the error and the parts of the finish", async () => {
    const down: Answer = { status: 503, body: { message: "Down" } };
    const done = { body: manual() as unknown as Record<string, unknown> };
    const navigate = vi.fn();
    const { container, submit } = await open([down, step(LoginForm), done], {
      renderWfError: ({ error, retry, expired }) => (
        <button onClick={retry}>{`${error.message} ${expired}`}</button>
      ),
      renderWfFinished: ({ payload }) => (
        <AsWfFinish
          payload={payload}
          navigate={navigate}
          renderPrimary={({ button: { label }, trigger }) => (
            <button onClick={trigger}>{`* ${label}`}</button>
          )}
        />
      ),
    });
    await click(button(container, "Down false"));
    await submit();
    await click(button(container, "* Continue"));
    expect(navigate).toHaveBeenCalledWith("/home");
  });
});

describe("the props of <AsWfForm>", () => {
  // A component around it, as an app has one, without type tricks.
  interface FlowProps extends Omit<AsWfFormOptionsProps, "path" | "types"> {
    tenant: string;
  }
  const Flow = ({ tenant, ...props }: FlowProps) => (
    <AsWfForm path={`/${tenant}`} types={types} {...props} />
  );

  it("`onFinishAction` hears the actions of the finish, not those of a step", async () => {
    const onFinishAction = vi.fn();
    const done = { body: manual() as unknown as Record<string, unknown> };
    const { requests, fetch } = server(step(LoginForm), done);
    const { container } = await render(
      <Flow
        tenant="acme"
        name="login"
        fetch={fetch}
        navigate={() => {}}
        onFinishAction={onFinishAction}
      />,
    );
    expect(requests[0]!.url).toBe("/acme");
    container.querySelector("form")!.requestSubmit();
    await settle();
    await click(button(container, "Continue"));
    expect(onFinishAction.mock.calls).toEqual([[{ type: "redirect", target: "/home" }]]);
  });

  // WHY: a value of the address bar in `input` answered the step that waits, unseen by the user.
  it.each<[string, Partial<AsWfFormOptionsProps>, string]>([
    ["a link", { initialToken: "link" }, "link"],
    ["a saved run", { persistToken: "session" }, "saved"],
  ])("%s: the first request resumes the run without `input`", async (_, props, token) => {
    sessionStorage.setItem("run", JSON.stringify({ token: "saved" }));
    const { requests } = await open([step(LoginForm, { token })], {
      ...props,
      persistTokenKey: "run",
      input: { authz: "x" },
    });
    sessionStorage.clear();
    expect(requests.map(({ body }) => body)).toEqual([{ wfid: "login", wfs: token }]);
  });

  // WHY: the form of the step before stayed, and its Submit sent the old answers to the next one.
  it("the next step failed: the message and Retry take the place of the form", async () => {
    const down = { body: { error: "Down", resendInput: false, wfs: "token" } };
    const { container, requests, input, submit } = await open([
      step(LoginForm),
      down,
      step(MfaForm),
    ]);
    await type(input("username"), "ann");
    await type(input("password"), "hunter2-typed");
    await submit(input("password"));
    expect(requests).toHaveLength(2);
    expect(container.querySelector("form")).toBeNull();
    expect(container.querySelector('[role="alert"]')!.textContent).toBe("Down");
    const buttons = [...container.querySelectorAll("button")];
    expect(buttons.map(({ textContent }) => textContent)).toEqual(["Retry"]);
    expect(document.activeElement).toBe(buttons[0]);

    await click(button(container, "Retry"));
    expect(requests[2]!.body).toEqual({ wfs: "token" });
    expect(container.querySelector('[role="alert"]')).toBeNull();
    expect(document.activeElement).toBe(input("code"));
  });

  it.each([
    ["no answer", () => Promise.reject(new TypeError("Load failed"))],
    ["a proxy with nobody behind it", async () => new Response("<h1>Bad</h1>", { status: 502 })],
  ])(
    "the first request got %s: it says so, and Retry starts the workflow once",
    async (_, first) => {
      const { requests, fetch } = server(step(LoginForm));
      let isUp = false;
      const { container, input } = await open([], {
        fetch: ((...args: Parameters<typeof fetch>) =>
          isUp ? fetch(...args) : first()) as typeof fetch,
      });
      expect(container.querySelector('[role="alert"]')!.textContent).toBe(
        AS_UI_MESSAGES.UI_OFFLINE_NOT_SENT,
      );
      const buttons = [...container.querySelectorAll("button")];
      expect(buttons.map(({ textContent }) => textContent)).toEqual([AS_UI_MESSAGES.UI_RETRY]);
      isUp = true;
      await click(buttons[0]!);
      expect(requests.map(({ body }) => body)).toEqual([{ wfid: "login" }]);
      expect(container.querySelector('[role="alert"]')).toBeNull();
      expect(input("username")).not.toBeNull();
    },
  );

  it("without an answer it says that there is no connection, and keeps what was typed", async () => {
    const { fetch } = server(step(LoginForm));
    const { container, input, submit } = await open([], { fetch });
    await type(input("username"), "ann");
    vi.mocked(fetch).mockRejectedValueOnce(new TypeError("Failed to fetch"));
    await submit();
    expect(container.querySelector('[role="alert"]')!.textContent).toBe(
      AS_UI_MESSAGES.UI_OFFLINE_NOT_SENT,
    );
    expect(input("username").value).toBe("ann");
  });

  it("a `fetch` of the app that gives up after a time is told, and the form can be sent again", async () => {
    const { fetch } = server(step(LoginForm), finish());
    const [onError, onLoading, onFinished] = [vi.fn(), vi.fn(), vi.fn()];
    const { container, input, submit } = await open([], { fetch, onError, onLoading, onFinished });
    await type(input("username"), "ann");
    vi.mocked(fetch).mockRejectedValueOnce(new DOMException("aborted", "AbortError"));
    await submit();
    const message = AS_UI_MESSAGES.UI_OFFLINE_NOT_SENT;
    expect(container.querySelector('[role="alert"]')!.textContent).toBe(message);
    expect(onError.mock.calls).toEqual([[{ message }]]);
    expect(onLoading).toHaveBeenLastCalledWith(false);
    expect(input("username").value).toBe("ann");
    await submit();
    expect(onFinished).toHaveBeenCalledTimes(1);
  });

  it("neither a token nor a typed password is in the page", async () => {
    const { container, input } = await open([step(LoginForm, { token: "run-token" })], {
      initialToken: "link-token",
      fetchOptions: { headers: { authorization: "access-token" } },
    });
    await type(input("password"), "hunter2-typed");
    expect(input("password").value).toBe("hunter2-typed");
    expect(markupOf(container)).not.toMatch(/-token|hunter2/);
  });
});

describe("<AsWfFinish>", () => {
  it("a payload that comes later than the screen gives its button the focus", async () => {
    const { container, rerender } = await render(<AsWfFinish payload={null} />);
    expect(document.activeElement).toBe(document.body);
    await rerender(<AsWfFinish payload={manual()} />);
    expect(document.activeElement).toBe(button(container, "Continue"));
    // The same payload again takes the focus from nowhere.
    button(container, "Continue").blur();
    await rerender(<AsWfFinish payload={manual()} />);
    expect(document.activeElement).toBe(document.body);
  });

  // WHY: a redirect that runs again takes the user back to where they just left.
  it("runs a redirect once, in StrictMode and for a payload that is made at every render", async () => {
    const navigate = vi.fn();
    let again: () => void;
    function Page() {
      const [, set] = useState(0);
      again = () => set((n) => n + 1);
      const next = { trigger: "immediate", action: { type: "redirect", target: "/home" } } as const;
      return (
        <AsWfFinish
          payload={{ finished: true, next }}
          navigate={navigate}
          onAction={() => again()}
        />
      );
    }
    await render(
      <StrictMode>
        <Page />
      </StrictMode>,
    );
    again!();
    await settle();
    expect(navigate.mock.calls).toEqual([["/home"]]);
  });

  it("Enter presses the primary button, and a dismissal is told", async () => {
    const navigate = vi.fn();
    const onDismiss = vi.fn();
    const { container } = await render(
      <AsWfFinish payload={manual()} navigate={navigate} onDismiss={onDismiss} />,
    );
    const screen = container.querySelector(".as-wf-finish")!;
    screen.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    expect(navigate).toHaveBeenCalledTimes(1);
    await click(button(container, "Close"));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});
