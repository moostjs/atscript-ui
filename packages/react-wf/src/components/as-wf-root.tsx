import type { ReactNode } from "react";
import { WfFormContext } from "../hooks/context";
import {
  stateOf,
  useWfForm,
  useWfFormContext,
  type UseWfFormOptions,
  type UseWfFormReturn,
} from "../hooks/use-wf-form";

/** Either the options of a workflow form, or one made with `useWfForm`. */
export type WfFormSource =
  | (UseWfFormOptions & { wf?: undefined })
  | ({
      /** A form made with `useWfForm`, to act on it from around it. */
      wf: UseWfFormReturn;
    } & { [K in keyof UseWfFormOptions]?: undefined });

export type AsWfRootProps = WfFormSource & {
  /** What to show; or a function that gets the form (`useWfForm`). */
  children?: ReactNode | ((wf: UseWfFormReturn) => ReactNode);
};

/**
 * A workflow form without any markup of its own: runs the workflow and hands it to what is inside,
 * which reads it with `useWfFormContext`. `<AsWfForm>` is this one with our markup.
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

function Provider({ wf, children }: { wf: UseWfFormReturn; children?: AsWfRootProps["children"] }) {
  return (
    <WfFormContext value={stateOf(wf)}>
      {typeof children === "function" ? <WithForm render={children} /> : children}
    </WfFormContext>
  );
}

function WithForm({ render }: { render: (wf: UseWfFormReturn) => ReactNode }) {
  return render(useWfFormContext());
}
