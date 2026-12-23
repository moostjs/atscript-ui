import { useRef, type ComponentPropsWithoutRef, type ReactNode } from "react";
import {
  type AsFormHandle,
  type AsFormState,
  useAsBusyFocus,
  useAsForm,
  useAsFormContext,
  type UseAsFormOptions,
  useAsFormState,
  useAsLocale,
} from "../hooks";
import { cx } from "../class-names";
import { AsField } from "./as-field";
import { AsFormRoot, type AsFormRootProps } from "./as-form-root";
import { AsIterator } from "./as-iterator";

/** What the render props of `<AsForm>` get: what the form shows, and the form. */
export type AsFormRenderState<TFormData = unknown, TFormContext = unknown> = AsFormState<
  TFormData,
  TFormContext
> &
  Pick<AsFormHandle<TFormData, TFormContext>, "submit" | "action" | "reset" | "revert"> & {
    form: AsFormHandle<TFormData, TFormContext>;
  };

type Render<TFormData, TFormContext, More = object> = (
  state: AsFormRenderState<TFormData, TFormContext> & More,
) => ReactNode;

interface AsFormViewProps<TFormData, TFormContext> extends Pick<
  AsFormRootProps<TFormData, TFormContext>,
  "components" | "hideRootTitle"
> {
  /** The components of the fields, by field type: `createDefaultTypes()`, or some of your own. */
  types: NonNullable<AsFormRootProps["types"]>;
  /** Leaves out the submit button, where one outside the form submits it (`<button form="id">`). */
  hideSubmit?: boolean | undefined;
  /** At the top of the form. */
  renderHeader?: Render<TFormData, TFormContext> | undefined;
  /** Before the fields. */
  renderBefore?: Render<TFormData, TFormContext> | undefined;
  /** After the fields. */
  renderAfter?: Render<TFormData, TFormContext> | undefined;
  /** Instead of the banner with the form's own error and those no field shows. */
  renderError?:
    | Render<TFormData, TFormContext, { message: string | undefined; dismiss: () => void }>
    | undefined;
  /** Instead of the submit button. */
  renderSubmit?: Render<TFormData, TFormContext, { text: string }> | undefined;
  /** At the bottom of the form. */
  renderFooter?: Render<TFormData, TFormContext> | undefined;
  /** Instead of the spinner over a loading form. */
  renderLoading?: Render<TFormData, TFormContext> | undefined;
}

type FormAttributes = Omit<
  ComponentPropsWithoutRef<"form">,
  keyof UseAsFormOptions | "action" | "children" | "dangerouslySetInnerHTML" | "onReset"
> & {
  /**
   * Where the browser sends a form that is submitted before the script runs. No function: the form
   * submits by `onSubmit`, and React would not call it.
   */
  action?: string | undefined;
};

/** With `form` the options are those of its `useAsForm`. */
export type AsFormProps<TFormData = unknown, TFormContext = unknown> = AsFormViewProps<
  TFormData,
  TFormContext
> &
  FormAttributes &
  (
    | (UseAsFormOptions<TFormData, TFormContext> & { form?: undefined })
    | ({
        /** A form made with `useAsForm`, to call its handle from around it. */
        form: AsFormHandle<TFormData, TFormContext>;
      } & { [K in keyof UseAsFormOptions]?: undefined })
  );

/**
 * A form from an `.as` type, with all its fields:
 *
 * ```tsx
 * const { def, formData } = useAsFormDef(ContactForm);
 * return <AsForm def={def} formData={formData} types={types} onSubmit={save} />;
 * ```
 *
 * Other attributes (`id`, `className`, `data-…`) go to the `<form>`.
 */
export function AsForm<TFormData = unknown, TFormContext = unknown>(
  props: AsFormProps<TFormData, TFormContext>,
) {
  if (props.form) return <FormView {...props} />;
  return <FormOfOptions {...props} />;
}

function FormOfOptions<TFormData, TFormContext>(
  props: AsFormViewProps<TFormData, TFormContext> &
    FormAttributes &
    UseAsFormOptions<TFormData, TFormContext> & { form?: undefined },
) {
  const {
    def,
    formData,
    formContext,
    firstValidation,
    errors,
    clientFactory,
    defaultOpenSections,
    sections,
    optionalMode,
    loading,
    trackChanges,
    onSubmit,
    onError,
    onAction,
    onUnsupportedAction,
    onChange,
    ...view
  } = props;
  const form = useAsForm({
    def,
    formData,
    formContext,
    firstValidation,
    errors,
    clientFactory,
    defaultOpenSections,
    sections,
    optionalMode,
    loading,
    trackChanges,
    onSubmit,
    onError,
    onAction,
    onUnsupportedAction,
    onChange,
  });
  return <FormView {...view} form={form} />;
}

type ViewProps<TFormData, TFormContext> = AsFormViewProps<TFormData, TFormContext> &
  FormAttributes & { form: AsFormHandle<TFormData, TFormContext> };

function FormView<TFormData, TFormContext>({
  types,
  components,
  hideRootTitle,
  ...element
}: ViewProps<TFormData, TFormContext>) {
  return (
    <AsFormRoot
      form={element.form}
      types={types}
      components={components}
      hideRootTitle={hideRootTitle}
    >
      <FormElement {...element} />
    </AsFormRoot>
  );
}

function FormElement<TFormData, TFormContext>({
  form,
  hideSubmit,
  renderHeader,
  renderBefore,
  renderAfter,
  renderError,
  renderSubmit,
  renderFooter,
  renderLoading,
  className,
  method = "post",
  ...attributes
}: Omit<ViewProps<TFormData, TFormContext>, "types">) {
  const def = useAsFormState((state) => state.def);
  const loading = useAsFormState((state) => state.loading);
  const mountKey = useAsFormState((state) => state.mountKey);
  const { ref, onSubmit } = form.formProps;
  const element = useRef<HTMLFormElement | null>(null);
  useAsBusyFocus(element, loading);
  return (
    <form
      {...attributes}
      method={method}
      ref={(node) => {
        element.current = node;
        ref(node);
      }}
      onSubmit={onSubmit}
      className={cx("as-form", className)}
      inert={loading}
    >
      {renderHeader && <Rendered render={renderHeader} />}
      {renderBefore && <Rendered render={renderBefore} />}
      <AsField key={mountKey} field={def.rootField} />
      {renderAfter && <Rendered render={renderAfter} />}
      <FormError render={renderError as Render<unknown, unknown, ErrorState> | undefined} />
      {!hideSubmit && <Submit render={renderSubmit as Render<unknown, unknown, SubmitState>} />}
      {/* The fields of `@ui.form.pushDown`. */}
      {def.pushDownFields.length > 0 && (
        <div key={`push-down-${mountKey}`} className="as-form-grid">
          <AsIterator def={def} fields={def.pushDownFields} />
        </div>
      )}
      {renderFooter && <Rendered render={renderFooter} />}
      {loading && (
        <div className="as-form-overlay">
          {renderLoading ? (
            <Rendered render={renderLoading} />
          ) : (
            <span className="as-form-overlay-icon" aria-hidden="true" />
          )}
        </div>
      )}
    </form>
  );
}

function useRenderState<TFormData, TFormContext>(): AsFormRenderState<TFormData, TFormContext> {
  const form = useAsFormContext<TFormData, TFormContext>();
  const state = useAsFormState(undefined, form);
  const { submit, action, reset, revert } = form;
  return { ...state, submit, action, reset, revert, form };
}

/** A render prop as a component: the form's own markup does not render when the state changes. */
function Rendered<TFormData, TFormContext, More extends object>({
  render,
  more,
}: {
  render: Render<TFormData, TFormContext, More>;
  more?: More;
}) {
  return render({ ...useRenderState<TFormData, TFormContext>(), ...(more as More) });
}

interface ErrorState {
  message: string | undefined;
  dismiss: () => void;
}

function FormError({ render }: { render?: Render<unknown, unknown, ErrorState> }) {
  const { t } = useAsLocale();
  const { dismissFormError } = useAsFormContext();
  const message = useAsFormState((state) => state.formError);
  const hidden = useAsFormState((state) => state.hiddenErrors);
  if (!message && !hidden.length) return null;
  if (render) return <Rendered render={render} more={{ message, dismiss: dismissFormError }} />;
  return (
    <div role="alert" className="as-form-error">
      <div className="as-form-error-message">
        {message}
        {hidden.length > 0 && (
          <ul className="as-form-error-list">
            {hidden.map((error) => (
              <li key={error.path}>
                {error.label}: {error.message}
              </li>
            ))}
          </ul>
        )}
      </div>
      <button type="button" className="as-form-error-dismiss" onClick={dismissFormError}>
        {t("UI_FORM_DISMISS")}
      </button>
    </div>
  );
}

interface SubmitState {
  text: string;
}

function Submit({ render }: { render?: Render<unknown, unknown, SubmitState> }) {
  const text = useAsFormState((state) => state.submitText);
  const disabled = useAsFormState((state) => state.submitDisabled);
  if (render) return <Rendered render={render} more={{ text }} />;
  return (
    <button type="submit" className="as-submit-btn" disabled={disabled}>
      {text}
    </button>
  );
}
