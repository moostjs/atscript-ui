import type { ReactNode } from "react";
import { AsForm, useAsLocale, type AsFormProps } from "@atscript/react-form";
import type { WfActionRequest, WfFinished, WfFormError } from "@atscript/ui-core/wf";
import {
  useWfFocus,
  useWfFormContext,
  type UseWfFormOptions,
  type UseWfFormReturn,
} from "../hooks";
import type { OrUndefined } from "../or-undefined";
import { AsWfRoot, type WfFormSource } from "./as-wf-root";
import { AsWfFinish, type AsWfFinishProps } from "./defaults/as-wf-finish";

/** What `renderWfError` gets. */
export interface AsWfErrorState extends Pick<UseWfFormReturn, "retry" | "restart" | "expired"> {
  error: WfFormError;
}

interface AsWfFormViewProps extends OrUndefined<
  Pick<
    AsFormProps,
    | "types"
    | "components"
    | "firstValidation"
    | "clientFactory"
    | "hideRootTitle"
    | "defaultOpenSections"
    | "hideSubmit"
    | "renderHeader"
    | "renderBefore"
    | "renderAfter"
    | "renderError"
    | "renderSubmit"
    | "renderFooter"
    | "renderLoading"
  >
> {
  /** The user submitted a step; its data goes out after this. */
  onSubmit?: ((data: unknown) => void) | undefined;
  /** The finish screen runs an action: a redirect, a reload or a dismissal. */
  onFinishAction?: ((action: WfActionRequest) => void) | undefined;
  /** The user closed the finish screen. */
  onDismiss?: (() => void) | undefined;
  /** Goes to the target of a redirect, with your router. Left out, the browser loads the address. */
  navigate?: AsWfFinishProps["navigate"] | undefined;
  /** Instead of the spinner before the first step. */
  renderWfLoading?: (() => ReactNode) | undefined;
  /** Instead of the message of a failed request: above the step, or alone when there is none. */
  renderWfError?: ((state: AsWfErrorState) => ReactNode) | undefined;
  /**
   * Instead of the finish screen; or that one with parts of your own. It gets its own `navigate`
   * and callbacks then:
   *
   * ```tsx
   * renderWfFinished={({ payload }) => (
   *   <AsWfFinish payload={payload} navigate={navigate} renderPrimary={…} />
   * )}
   * ```
   */
  renderWfFinished?:
    | ((state: { response: unknown; payload: WfFinished | null }) => ReactNode)
    | undefined;
}

/** The props of an `<AsWfForm>` that makes its own workflow form; for a component around it. */
export interface AsWfFormOptionsProps extends AsWfFormViewProps, UseWfFormOptions {
  wf?: undefined;
}

/** With `wf` the options are those of its `useWfForm`. */
export type AsWfFormProps =
  | AsWfFormOptionsProps
  | (AsWfFormViewProps & Extract<WfFormSource, { wf: UseWfFormReturn }>);

/**
 * A workflow, step by step: each step's form, the wait, a failure, and the end.
 *
 * ```tsx
 * <AsWfForm path="/api/wf" name="auth/login" types={types} onFinished={() => navigate("/")} />
 * ```
 */
export function AsWfForm(props: AsWfFormProps) {
  const {
    types,
    components,
    firstValidation,
    clientFactory,
    hideRootTitle,
    defaultOpenSections,
    hideSubmit,
    renderHeader,
    renderBefore,
    renderAfter,
    renderError,
    renderSubmit,
    renderFooter,
    renderLoading,
    onSubmit,
    onFinishAction,
    onDismiss,
    navigate,
    renderWfLoading,
    renderWfError,
    renderWfFinished,
    ...source
  } = props;
  const form = {
    types,
    components,
    firstValidation,
    clientFactory,
    hideRootTitle,
    defaultOpenSections,
    hideSubmit,
    renderHeader,
    renderBefore,
    renderAfter,
    renderError,
    renderSubmit,
    renderFooter,
    renderLoading,
  };
  return (
    <AsWfRoot {...source}>
      <Screens
        form={form}
        onSubmit={onSubmit}
        renderWfLoading={renderWfLoading}
        renderWfError={renderWfError}
        renderWfFinished={
          renderWfFinished ??
          (({ payload }) => (
            <AsWfFinish
              payload={payload}
              navigate={navigate}
              onAction={onFinishAction}
              onDismiss={onDismiss}
            />
          ))
        }
      />
    </AsWfRoot>
  );
}

interface ScreensProps extends Pick<
  AsWfFormViewProps,
  "onSubmit" | "renderWfLoading" | "renderWfError"
> {
  form: Omit<StepProps, "wf" | "onSubmit">;
  renderWfFinished: NonNullable<AsWfFormViewProps["renderWfFinished"]>;
}

function Screens({
  form,
  onSubmit,
  renderWfLoading,
  renderWfError,
  renderWfFinished,
}: ScreensProps) {
  const wf = useWfFormContext();
  const screen = useWfFocus();
  const { formDef, loading, error, finished, response, finishedPayload } = wf;
  if (loading && !formDef) {
    return (
      <div className="as-wf-form-loading">
        {renderWfLoading ? (
          renderWfLoading()
        ) : (
          <div className="as-form-overlay">
            <span className="as-form-overlay-icon" aria-hidden="true" />
          </div>
        )}
      </div>
    );
  }
  if (error && !formDef) {
    return (
      <div ref={screen}>
        {renderWfError ? renderWfError(errorState(wf, error)) : <Failure wf={wf} error={error} />}
      </div>
    );
  }
  if (finished) {
    return <div>{renderWfFinished({ response, payload: finishedPayload })}</div>;
  }
  if (!formDef) return null;
  return (
    <div ref={screen}>
      {error &&
        (renderWfError ? renderWfError(errorState(wf, error)) : <ErrorMessage error={error} />)}
      <Step key={wf.formKey} {...form} wf={wf} onSubmit={onSubmit} />
    </div>
  );
}

const errorState = (
  { retry, restart, expired }: UseWfFormReturn,
  error: WfFormError,
): AsWfErrorState => ({ error, retry, restart, expired });

function ErrorMessage({ error }: { error: WfFormError }) {
  const { t } = useAsLocale();
  return (
    <div role="alert" className="as-wf-form-error">
      {error.message ?? t("UI_ERROR")}
    </div>
  );
}

/** A failure without a step to go back to. */
function Failure({ wf, error }: { wf: UseWfFormReturn; error: WfFormError }) {
  const { t } = useAsLocale();
  return (
    <>
      <ErrorMessage error={error} />
      <div className="as-wf-finish-actions">
        {/* `retry` of an expired run starts over. */}
        <button type="button" className="as-wf-finish-primary" onClick={() => void wf.retry()}>
          {t(wf.expired ? "UI_WF_START_OVER" : "UI_RETRY")}
        </button>
      </div>
    </>
  );
}

type StepProps = Omit<AsFormProps, keyof UseWfFormOptions | "form" | "onSubmit"> & {
  wf: UseWfFormReturn;
  onSubmit?: ((data: unknown) => void) | undefined;
};

function Step({ wf, onSubmit, ...form }: StepProps) {
  const act = (name: string, data: unknown) => void wf.dispatchAction(name, data);
  return (
    <AsForm
      {...form}
      def={wf.formDef!}
      formData={wf.formData!}
      errors={wf.errors}
      formContext={wf.formContext}
      loading={wf.loading}
      onSubmit={(data) => {
        onSubmit?.(data);
        void wf.submit(data);
      }}
      onAction={act}
      onUnsupportedAction={act}
    />
  );
}
