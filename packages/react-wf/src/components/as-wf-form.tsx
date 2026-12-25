import type { ReactNode } from "react";
import { AsForm, useAsLocale, type AsFormProps } from "@atscript/react-form";
import type { WfActionRequest, WfFinished, WfFormError } from "@atscript/ui-core/wf";
import {
  useWfFocus,
  useWfFormContext,
  useWfFormState,
  type AsWfFormHandle,
  type AsWfFormState,
  type UseWfFormOptions,
} from "../hooks";
import { AsWfRoot, type AsWfFormSource } from "./as-wf-root";
import { AsWfFinish, type AsWfFinishProps } from "./defaults/as-wf-finish";

/** What `renderWfError` gets. */
export interface AsWfErrorState extends Pick<AsWfFormHandle, "retry" | "restart"> {
  error: WfFormError;
  expired: boolean;
}

/** A step's form; what the server passes on to it is its context. */
type StepFormProps = AsFormProps<unknown, Record<string, unknown>>;

interface AsWfFormViewProps extends Pick<
  StepFormProps,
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
> {
  /** The user submitted a step; its data goes out after this. */
  onSubmit?: ((data: unknown) => void) | undefined;
  /** The finish screen runs an action: a redirect, a reload or a dismissal. */
  onFinishAction?: ((action: WfActionRequest) => void) | undefined;
  /** The user closed the finish screen. */
  onDismiss?: (() => void) | undefined;
  /**
   * Your router, for a redirect to a path (`/home`). The browser loads a full address, also one of
   * the app's own host, and a path this fails for.
   */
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
   * renderWfFinished={({ payload, response }) => (
   *   <AsWfFinish payload={payload} response={response} navigate={navigate} renderPrimary={…} />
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
  | (AsWfFormViewProps & Extract<AsWfFormSource, { wf: AsWfFormHandle }>);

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
          (({ payload, response }) => (
            <AsWfFinish
              payload={payload}
              response={response}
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
  form: Omit<StepProps, "state" | "onSubmit">;
  renderWfFinished: NonNullable<AsWfFormViewProps["renderWfFinished"]>;
}

function Screens({
  form,
  onSubmit,
  renderWfLoading,
  renderWfError,
  renderWfFinished,
}: ScreensProps) {
  const { retry, restart } = useWfFormContext();
  const state = useWfFormState();
  const screen = useWfFocus();
  const { formDef, loading, error, expired, finished, response, finishedPayload } = state;
  const failure = error && { error, retry, restart, expired };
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
  if (failure && !formDef) {
    return (
      <div ref={screen}>{renderWfError ? renderWfError(failure) : <Failure {...failure} />}</div>
    );
  }
  if (finished) {
    return <div>{renderWfFinished({ response, payload: finishedPayload })}</div>;
  }
  if (!formDef) return null;
  return (
    <div ref={screen}>
      {failure && (renderWfError ? renderWfError(failure) : <ErrorMessage error={failure.error} />)}
      <Step key={state.formKey} {...form} state={state} onSubmit={onSubmit} />
    </div>
  );
}

function ErrorMessage({ error }: { error: WfFormError }) {
  const { t } = useAsLocale();
  return (
    <div role="alert" className="as-wf-form-error">
      {error.message ?? t("UI_ERROR")}
    </div>
  );
}

/** A failure without a step to go back to. */
function Failure({ error, expired, retry }: AsWfErrorState) {
  const { t } = useAsLocale();
  return (
    <>
      <ErrorMessage error={error} />
      <div className="as-wf-finish-actions">
        {/* `retry` of an expired run starts over. */}
        <button type="button" className="as-wf-finish-primary" onClick={() => void retry()}>
          {t(expired ? "UI_WF_START_OVER" : "UI_RETRY")}
        </button>
      </div>
    </>
  );
}

type StepProps = Omit<StepFormProps, keyof UseWfFormOptions | "form" | "onSubmit"> & {
  state: AsWfFormState;
  onSubmit?: ((data: unknown) => void) | undefined;
};

function Step({ state, onSubmit, ...form }: StepProps) {
  const wf = useWfFormContext();
  const act = (name: string, data: unknown) => void wf.dispatchAction(name, data);
  return (
    <AsForm
      {...form}
      def={state.formDef!}
      formData={state.formData!}
      errors={state.errors}
      formContext={state.formContext}
      loading={state.loading}
      onSubmit={(data) => {
        onSubmit?.(data);
        void wf.submit(data);
      }}
      onAction={act}
      onUnsupportedAction={act}
    />
  );
}
