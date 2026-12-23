import type { ReactNode } from "react";
import * as wf from "../index";
import { AsWfForm, AsWfRoot, type AsWfFormHandle, type UseWfFormOptions } from "../index";
import { createDefaultTypes } from "@atscript/react-form";
import { sweep, type Counter } from "../../../react-form/src/__tests__/render-counts";
import { LoginForm } from "./fixtures/login-form.as";
import { finish, server, step } from "./helpers";

/** Everything a workflow form takes as an object or a function, new at each call. */
const inline = (fetch: typeof globalThis.fetch): UseWfFormOptions => ({
  path: "/wf",
  name: "login",
  input: { from: { page: "home" } },
  fetch: (...args) => fetch(...args),
  onFinished: () => {},
  onError: () => {},
  onForm: () => {},
  onLoading: () => {},
  onToken: () => {},
});

const beside =
  (use: (handle: AsWfFormHandle) => unknown, answers = [step(LoginForm)]) =>
  (counter: Counter) => {
    const { fetch } = server(...answers);
    return function Page(): ReactNode {
      counter.one();
      const handle = wf.useWfForm(inline(fetch));
      use(handle);
      return (
        <AsWfForm
          wf={handle}
          types={createDefaultTypes()}
          navigate={() => {}}
          onFinishAction={() => {}}
          renderHeader={(state) => state.title}
        />
      );
    };
  };

const inside = (use: () => unknown) => (counter: Counter) => {
  const { fetch } = server(step(LoginForm));
  function Inside() {
    counter.one();
    use();
    return null;
  }
  return function Page(): ReactNode {
    return (
      <AsWfRoot {...inline(fetch)}>
        <Inside />
      </AsWfRoot>
    );
  };
};

const END = finish({
  next: {
    trigger: "manual",
    primary: { label: "Go", action: { type: "dismiss" } },
    options: [{ label: "Stay", action: { type: "dismiss" } }],
  },
});

sweep(
  wf,
  {
    useWfForm: beside(() => {}),
    useWfFormState: beside((h) => wf.useWfFormState(undefined, h)),
    "useWfFormState: a new object": beside((h) =>
      wf.useWfFormState((s) => ({ loading: s.loading, step: s.formKey }), h),
    ),
    "useWfFormState: objects in an object": beside((h) =>
      wf.useWfFormState(
        (s) => ({ errors: { ...s.errors }, fields: s.formDef?.fields.map((f) => f.name) }),
        h,
      ),
    ),
    "useWfFormState: inside": inside(() => wf.useWfFormState((s) => ({ ...s }))),
    useWfFormContext: inside(() => wf.useWfFormContext()),
    useWfFocus: inside(() => wf.useWfFocus()),
    useWfFinish: beside(
      () =>
        wf.useWfFinish({
          payload: { ...(END.body as never as wf.WfFinished) },
          navigate: () => {},
          onAction: () => {},
          onDismiss: () => {},
        }),
      [END],
    ),
  },
  { mount: 8, again: 3 },
);
