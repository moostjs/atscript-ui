import type { ReactNode } from "react";
import { WfFormContext } from "../hooks/context";
import type { AsWfFormHandle, AsWfFormState } from "../hooks/form-handle";
import {
  useWfForm,
  useWfFormContext,
  useWfFormState,
  type UseWfFormOptions,
} from "../hooks/use-wf-form";

/** Either the options of a workflow form, or one made with `useWfForm`. */
export type AsWfFormSource =
  | (UseWfFormOptions & { wf?: undefined })
  | ({
      /** A form made with `useWfForm`, to act on it from around it. */
      wf: AsWfFormHandle;
    } & { [K in keyof UseWfFormOptions]?: undefined });

/** What a function as the children of `<AsWfRoot>` gets: what the form shows, and the form. */
export interface AsWfFormRenderState extends AsWfFormState {
  wf: AsWfFormHandle;
}

export type AsWfRootProps = AsWfFormSource & {
  /** What to show; or a function that gets what the form shows, and the form as `wf`. */
  children?: ReactNode | ((state: AsWfFormRenderState) => ReactNode);
};

/**
 * A workflow form without any markup of its own: runs the workflow and hands it to what is inside,
 * which reads it with `useWfFormState`. `<AsWfForm>` is this one with our markup.
 */
export function AsWfRoot(props: AsWfRootProps) {
  if (props.wf) return <Provider wf={props.wf}>{props.children}</Provider>;
  return <OfOptions {...props} />;
}

function OfOptions({
  children,
  ...options
}: UseWfFormOptions & { wf?: undefined; children?: AsWfRootProps["children"] }) {
  return <Provider wf={useWfForm(options)}>{children}</Provider>;
}

function Provider({ wf, children }: { wf: AsWfFormHandle; children?: AsWfRootProps["children"] }) {
  return (
    <WfFormContext value={wf}>
      {typeof children === "function" ? <WithState render={children} /> : children}
    </WfFormContext>
  );
}

function WithState({ render }: { render: (state: AsWfFormRenderState) => ReactNode }) {
  const wf = useWfFormContext();
  return render({ ...useWfFormState(), wf });
}
