import type { FormEvent } from "react";
import type {
  ClientFactory,
  FormDef,
  FormDiffOptions,
  FormFieldChange,
  TOptionalMode,
} from "@atscript/ui";
import {
  resetKeepingFocus,
  type AsFormPatchHandle,
  type Form,
  type TAsFormSubmitResult,
  type TAsHiddenError,
} from "@atscript/ui-core/form";
import { DEV } from "@atscript/ui";
import { computed, plainOf, type ComputedRef, type Unit } from "@atscript/ui-core/reactivity";

/**
 * What a form shows, as plain values. Read it with `useAsFormState`; the same names are what the
 * render props of `<AsForm>` get.
 */
export interface AsFormState<TFormData = unknown, TFormContext = unknown> {
  /** The form's definition: its fields, for your own layout. */
  readonly def: FormDef;
  /**
   * Another number after each reset, for the definition of another form, and whenever the data has
   * become so different that the fields start over: a `key` for components of yours that keep something of the old data.
   */
  readonly mountKey: number;
  /** The form's title, from `@ui.form.fn.title` / `@meta.label`. */
  readonly title: string | undefined;
  readonly description: string | undefined;
  /** A copy of the form's data, `{ value }`: a new one after each change. */
  readonly data: TFormData;
  /** The app's `errors`, without those the user has dealt with. */
  readonly errors: Readonly<Record<string, string | undefined>> | undefined;
  /** The form's own error: a failing rule of its interface, else `__form` of `errors`. */
  readonly formError: string | undefined;
  /** The errors no field on the page shows (hidden ones, a path without a field), each with a label: the form's banner lists them. */
  readonly hiddenErrors: readonly TAsHiddenError[];
  /** Whether the submit button is disabled (`@ui.form.fn.submitDisabled`, or `loading`). */
  readonly disabled: boolean;
  readonly loading: boolean;
  readonly submitText: string;
  readonly formContext: TFormContext | undefined;
  /** Whether the data differs from what was loaded; `false` without `trackChanges`. */
  readonly isDirty: boolean;
  /** What differs, field by field; empty without `trackChanges`. */
  readonly changes: readonly FormFieldChange[];
  /** Whether the field at a path differs from what was loaded: `state.isDirtyPath("address.city")`. */
  readonly isDirtyPath: (path: string) => boolean;
  /** The change as a patch of the record, for a page that shows it; to save it, `getPatch` of the handle. */
  readonly getPatch: (options?: FormDiffOptions) => Record<string, unknown>;
  /** The form's optional mode; `undefined` for the app-wide default. */
  readonly optionalMode: TOptionalMode | undefined;
  /** Whether the form edits a stored record. */
  readonly edit: boolean;
}

/**
 * A form, from `useAsForm`: what to do with it. The object is the same for the life of the
 * component that made it. Its functions are for events and effects: one called while rendering
 * says what is true then, and nothing renders again when that changes (the React Compiler keeps the
 * first answer). What the form shows is read with `useAsFormState`, which has `isDirtyPath`,
 * `getPatch` and `changes` too.
 *
 * `TFormData` is the container `{ value }` of the form's data.
 */
export interface AsFormHandle<TFormData = unknown, TFormContext = unknown> extends Pick<
  AsFormPatchHandle,
  "getPatch" | "getChanges" | "isDirtyPath" | "rebase" | "rebaseOnto"
> {
  /**
   * Validates and submits, as the submit button does: `onSubmit` or `onError` is called, and the outcome returned.
   * While the form is `loading` it does nothing, and returns `{ ok: false, errors: [] }`.
   */
  submit: () => TAsFormSubmitResult<TFormData>;
  /** Runs a form action as its button does: `onAction`, or `onUnsupportedAction`, gets the data, not validated. */
  action: (name: string) => void;
  /** Gives the fields the values of a new form and clears all errors. Also the new state to track changes from. */
  reset: () => Promise<void>;
  /** Discards the edits: the fields go back to the loaded data. Does nothing without `trackChanges`. */
  revert: () => Promise<void>;
  /** Clears all errors. */
  clearErrors: () => void;
  /** Sets errors by path, as a server's answer to a save. */
  setErrors: (errors: Record<string, string>) => void;
  /** Hides the one of `errors` at a path, as an edit of the field does. */
  dismissError: (path: string) => void;
  /** Hides the banner until the next submit. */
  dismissFormError: () => void;
  /** What the form shows now. For an event handler; while rendering, `useAsFormState`. */
  getState: () => AsFormState<TFormData, TFormContext>;
  /** For a `<form>` of your own around the fields: `<form {...form.formProps}>`. */
  formProps: AsFormElementProps;
  /** @internal */
  readonly [CORE]: AsFormCore;
}

export interface AsFormElementProps {
  /** For a submit before the script runs: a GET would write what was typed into the address. */
  method: "post";
  ref: (element: HTMLFormElement | null) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}

const CORE = Symbol("react-form.core");

/** What the hooks of a form read, and the app does not get. */
export interface AsFormCore {
  id: number;
  form: Form;
  /** Runs the form, while `<AsFormRoot>` is on the page. */
  unit: Unit;
  /** Its `<form>`, once that is on the page. */
  element: () => HTMLFormElement | null;
  /** What its pickers reach their dictionaries with, when it is not the app-wide one. */
  clientFactory?: ClientFactory;
  /** {@link AsFormHandle.getState}: each property reads the form when it is read. */
  state: AsFormState;
  /** Every property of `state`, as a new object after each change. */
  snapshot: ComputedRef<AsFormState>;
}

export const coreOf = (handle: Pick<AsFormHandle, typeof CORE>): AsFormCore => handle[CORE];

let lastId = 0;

const NO_CHANGES: FormFieldChange[] = [];
const NO_PATCH: Pick<
  AsFormPatchHandle,
  "getPatch" | "getChanges" | "isDirtyPath" | "rebase" | "rebaseOnto"
> = {
  getPatch: (_options?: FormDiffOptions) => ({}),
  getChanges: () => [],
  isDirtyPath: () => false,
  rebase: () => {},
  rebaseOnto: () => ({ conflicts: [], reapplied: [] }),
};

export function createFormHandle<TFormData, TFormContext>(
  form: Form<TFormData, TFormContext>,
  {
    def,
    loading,
    clientFactory,
  }: { def: () => FormDef; loading: () => boolean; clientFactory?: ClientFactory },
): AsFormHandle<TFormData, TFormContext> {
  const { patch } = form;
  const { getPatch, getChanges, isDirtyPath, rebase, rebaseOnto } = patch ?? NO_PATCH;
  const state: AsFormState<TFormData, TFormContext> = {
    get def() {
      return def();
    },
    get mountKey() {
      return form.remountKey.value;
    },
    get title() {
      return form.title.value;
    },
    get description() {
      return form.description.value;
    },
    get data() {
      return plainOf((form.handle.shownData ?? form.data).value) as TFormData;
    },
    get errors() {
      return form.errors.value;
    },
    get formError() {
      return form.formError.value;
    },
    get hiddenErrors() {
      return form.hiddenErrors.value;
    },
    get disabled() {
      return form.submitDisabled.value;
    },
    get loading() {
      return loading();
    },
    get submitText() {
      return form.submitText.value;
    },
    get formContext() {
      return form.formContext.value;
    },
    get isDirty() {
      return patch?.isDirty.value ?? false;
    },
    get changes() {
      return plainOf(patch?.changes.value ?? NO_CHANGES);
    },
    // Other functions after each change: what was rendered with one is rendered again.
    get isDirtyPath() {
      void patch?.changes.value;
      return (path: string) => isDirtyPath(path);
    },
    get getPatch() {
      void patch?.changes.value;
      return (options?: FormDiffOptions) => getPatch(options);
    },
    get optionalMode() {
      return form.handle.optional.mode.value;
    },
    get edit() {
      return form.handle.optional.edit.value;
    },
  };
  let element: HTMLFormElement | null = null;
  let running = false;
  function submit() {
    // It would be sent without the rules of any field.
    if (!running) {
      console.warn(
        "[react-form] submit() of a form that is not on the page: render <AsForm form={form}>, " +
          "or your fields inside <AsFormRoot form={form}>.",
      );
    }
    return form.onSubmit();
  }
  return {
    submit,
    action: form.invokeAction,
    // A reset gives the fields new inputs: the focus goes from the old one to the first of them.
    reset: () => resetKeepingFocus(form.reset, element),
    revert: () => resetKeepingFocus(form.revert, element),
    clearErrors: form.clearErrors,
    setErrors: form.setErrors,
    dismissError: form.dismissError,
    dismissFormError: form.dismissFormError,
    getPatch,
    getChanges,
    isDirtyPath,
    rebase,
    rebaseOnto,
    getState: () => state,
    formProps: {
      method: "post",
      ref(next) {
        element = next;
      },
      onSubmit(event) {
        // A form in a dialog of this one is no child of it in the page, but in React's tree: its
        // submit comes by here too.
        if (event.target !== event.currentTarget) return;
        event.preventDefault();
        event.stopPropagation();
        submit();
      },
    },
    [CORE]: {
      id: ++lastId,
      form: form as unknown as Form,
      unit: {
        start() {
          if (DEV && running) {
            console.error(
              "[react-form] One form is on the page twice: a handle of `useAsForm` belongs to one " +
                "<AsForm> or <AsFormRoot>. Call `useAsForm` once for each.",
            );
          }
          running = true;
          const stop = form.start();
          return () => {
            running = false;
            stop();
          };
        },
      },
      element: () => element,
      clientFactory,
      state,
      snapshot: computed(() => ({ ...state })),
    },
  };
}
