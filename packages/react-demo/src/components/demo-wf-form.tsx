import type { ReactNode } from "react";
import { AsWfForm, type AsWfFormProps } from "@atscript/react-wf";
import { sharedFetch } from "@atscript/vue-demo/src/client/api/fetch";
import { types } from "./showcase";

type Props = Omit<Extract<AsWfFormProps, { wf?: undefined }>, "path" | "types">;

export const submitClass =
  "c8-filled scope-primary h-fingertip-m px-$m rounded-base font-600 disabled:opacity-50";

/** A workflow of the demo's server, with the button of its pages. */
export function DemoWfForm({
  submit,
  busy,
  fixed,
  ...form
}: Props & {
  /** The text of the button when the step names none; `fixed`: whatever the step says. */
  submit: string;
  busy: string;
  fixed?: boolean;
}) {
  return (
    <AsWfForm
      path="/api/wf"
      types={types}
      fetch={sharedFetch}
      firstValidation="on-submit"
      renderSubmit={({ disabled, loading, text }) => (
        <button type="submit" disabled={disabled || loading} className={submitClass}>
          {loading ? busy : fixed ? submit : (text ?? submit)}
        </button>
      )}
      {...form}
    />
  );
}

/** The same for the pages of an account, which wait and fail with a word. */
export function AccountWfForm({
  wait = "Loading…",
  ...form
}: Parameters<typeof DemoWfForm>[0] & { wait?: string }) {
  return (
    <DemoWfForm
      renderWfLoading={() => <div className="p-4 text-sm opacity-60">{wait}</div>}
      renderWfError={({ error, retry }) => (
        <div className="p-4 text-red-600 text-sm">
          <p>{error.message ?? "Error"}</p>
          <button type="button" className="mt-2 underline" onClick={() => void retry()}>
            Retry
          </button>
        </div>
      )}
      {...form}
    />
  );
}

/** The frame of a page that shows one workflow. */
export function WfDemoPage({
  title,
  lead,
  children,
}: {
  title: string;
  lead: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="min-h-screen p-$l">
      <div className="max-w-[520px] mx-auto flex flex-col gap-$m">
        <h1 className="text-lg font-700 m-0">{title}</h1>
        <p className="text-callout text-current/70 m-0">{lead}</p>
        {children}
      </div>
    </div>
  );
}
