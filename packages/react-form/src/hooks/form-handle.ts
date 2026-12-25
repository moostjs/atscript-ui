import type { FormEvent } from "react";
import type {
  ClientFactory,
  FormDef,
  FormDiffOptions,
  FormFieldChange,
  FormRebaseOptions,
  TOptionalMode,
} from "@atscript/ui";
import {
  isDataFor,
  resetKeepingFocus,
  type AsFormPatchHandle,
  type Form,
  type RebaseOntoResult,
  type TAsFormSubmitResult,
  type TAsHiddenError,
} from "@atscript/ui-core/form";
import { DEV } from "@atscript/ui";
import { keptParts, remember } from "./same";
import { writeAtOnce } from "./use-tracked";
import { plainOf, reactive, type Unit } from "@atscript/ui-core/reactivity";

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
  /** A copy of the form's data: a new one after each change. */
  readonly data: TFormData;
  /** The app's `errors`, without those the user has dealt with. */
  readonly errors: Readonly<Record<string, string | undefined>> | undefined;
  /** The form's own error: a failing rule of its interface, else `__form` of `errors`. */
  readonly formError: string | undefined;
  /** The errors no field on the page shows (hidden ones, a path without a field), each with a label: the form's banner lists them. */
  readonly hiddenErrors: readonly TAsHiddenError[];
  /** Whether the submit button is disabled (`@ui.form.fn.submit.disabled`, or `loading`). */
  readonly submitDisabled: boolean;
  /**
   * Whether the form's model says that it has no submit button (`@ui.form.submit.hidden`,
   * `@ui.form.fn.submit.hidden`): Enter in an input does not submit it then. Not `hideSubmit` of
   * the app, which has a button of its own.
   */
  readonly submitHidden: boolean;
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
  readonly getPatch: <TPatch extends Record<string, any> = Record<string, unknown>>(
    options?: FormDiffOptions,
  ) => TPatch;
  /** The form's optional mode; `undefined` for the app-wide default. */
  readonly optionalMode: TOptionalMode | undefined;
  /** Whether the form edits a stored record. */
  readonly edit: boolean;
}

// By the type of a method, a handle of any form goes where one of `unknown` data is asked for.
type Rebase<TFormData> = {
  /**
   * Takes the current data as saved: for a save during which nothing could be typed. It can be
   * an event handler as it is; the event is ignored.
   */
  bivarianceHack(): void;
  /**
   * Takes `sent` as saved: the form's data when the save began, `form.getState().data`. The
   * form's data stays as it is, and what the user changed since is an edit. When the server has
   * more to tell (a new version, fields of its own), {@link AsFormHandle.rebaseOnto} the row
   * read after the save next.
   *
   * Not what `onSubmit` gets: that is normalized and lacks the fields the server owns. With
   * anything but data of this form, `undefined` too, the current data is taken as saved, and
   * development reports it.
   */
  bivarianceHack(sent: TFormData): void;
}["bivarianceHack"];
type RebaseOnto<TFormData> = {
  bivarianceHack(row: TFormData, options?: FormRebaseOptions): RebaseOntoResult;
}["bivarianceHack"];

/**
 * A form, from `useAsForm`: what to do with it. The object is the same for the life of the
 * component that made it. Its functions are for events and effects: one called while rendering
 * says what is true then, and nothing renders again when that changes (the React Compiler keeps the
 * first answer). What the form shows is read with `useAsFormState`, which has `isDirtyPath`,
 * `getPatch` and `changes` too.
 *
 * `TFormData` is the type of the form's data.
 */
export interface AsFormHandle<TFormData = unknown, TFormContext = unknown> extends Pick<
  AsFormPatchHandle,
  "getPatch" | "getChanges" | "isDirtyPath"
> {
  /**
   * Starts to track from new data after a save, so that the form counts as unchanged. The fields
   * keep their state. Does nothing without `trackChanges`.
   */
  rebase: Rebase<TFormData>;
  /**
   * Takes over a newer version of the record, with the user's edits on top: fields the user has not
   * changed take the value of `row`, the edits stay. A field changed on both sides, to different
   * values, is a conflict: `options.conflict` `"ours"` (default) keeps the user's value, `"theirs"`
   * takes that of `row`. The next `getPatch()` has the edits that were kept, and nothing else.
   *
   * No row at all (`undefined`), or something else than data of this form, changes nothing and is
   * reported in development. Returns the paths in conflict and the edits that were kept: none
   * without `trackChanges`.
   */
  rebaseOnto: RebaseOnto<TFormData>;
  /**
   * Validates and submits, as the submit button does: `onSubmit` or `onError` is called, and the outcome returned.
   * While the form is `loading` it does nothing, and returns `{ ok: false, errors: [] }`.
   */
  submit: () => TAsFormSubmitResult<{ value: TFormData }>;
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
  /** Every property of `state`, as a new object. */
  readAll: () => AsFormState;
}

export const coreOf = (handle: Pick<AsFormHandle, typeof CORE>): AsFormCore => handle[CORE];

let lastId = 0;

const NO_CHANGES: FormFieldChange[] = [];
const NO_PATCH: Pick<AsFormPatchHandle, "getPatch" | "getChanges" | "isDirtyPath"> = {
  getPatch: (() => ({})) as AsFormPatchHandle["getPatch"],
  getChanges: () => [],
  isDirtyPath: () => false,
};

/** The core tracks its container `{ value }`; an app has the record itself. */
function rebasesOf<TFormData>(
  { patch, data }: Form,
  def: () => FormDef,
): Pick<AsFormHandle<TFormData>, "rebase" | "rebaseOnto"> {
  function fits(value: unknown) {
    const current = (data.value as { value?: unknown }).value;
    return (value !== undefined || current === undefined) && isDataFor(value, current, def());
  }
  const report = (message: string) => {
    if (DEV) console.error(`[atscript-ui] ${message}`);
  };
  return {
    // `rebase()` and `rebase(undefined)`, the answer of a save without one, are not the same.
    rebase(...given: [sent?: unknown]) {
      if (!patch) return;
      const [sent] = given;
      if (given.length === 0 || isEvent(sent)) return patch.rebase();
      if (fits(sent)) return patch.rebase({ value: sent });
      report(
        "rebase() got something that is no data of this form, and took the current data as saved, " +
          "with anything typed during the save. Give it the data from when the save began, " +
          "`form.getState().data`, or nothing: `.then(() => form.rebase())`, not " +
          "`.then(form.rebase)`.",
      );
      patch.rebase();
    },
    rebaseOnto(row, options) {
      if (!patch) return { conflicts: [], reapplied: [] };
      if (fits(row)) return writeAtOnce(() => patch.rebaseOnto({ value: row }, options));
      report(
        "rebaseOnto() got something that is no data of this form, and did nothing, as it would " +
          "have emptied the form. Give it the row itself: `form.rebaseOnto(row)`.",
      );
      return { conflicts: [], reapplied: patch.getChanges() };
    },
  };
}

/** Data of the form, which it edits in place, as another object after each edit. */
const copyOf = (value: unknown) =>
  typeof value === "object" && value !== null ? plainOf(reactive(value)) : value;

const isEvent = (value: unknown) =>
  typeof (value as { preventDefault?: unknown } | null | undefined)?.preventDefault === "function";

export function createFormHandle<TFormData, TFormContext>(
  form: Form<{ value: TFormData }, TFormContext>,
  {
    def,
    loading,
    clientFactory,
  }: { def: () => FormDef; loading: () => boolean; clientFactory?: ClientFactory },
): AsFormHandle<TFormData, TFormContext> {
  const { patch } = form;
  const { getPatch, getChanges, isDirtyPath } = patch ?? NO_PATCH;
  const state = keptParts<AsFormState<TFormData, TFormContext>>({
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
      const { value } = (form.handle.shownData ?? form.data).value as { value: TFormData };
      return plainOf(value);
    },
    get errors() {
      return remember(form.errors.value);
    },
    get formError() {
      return form.formError.value;
    },
    get hiddenErrors() {
      return form.hiddenErrors.value;
    },
    get submitDisabled() {
      return form.submitDisabled.value;
    },
    get submitHidden() {
      return form.submitHidden.value;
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
      if (!patch) return NO_CHANGES;
      return patch.changes.value.map((change) => ({ ...change, after: copyOf(change.after) }));
    },
    // Other functions after each change: what was rendered with one is rendered again.
    get isDirtyPath() {
      void patch?.changes.value;
      return (path: string) => isDirtyPath(path);
    },
    get getPatch() {
      void patch?.changes.value;
      return ((options) => getPatch(options)) as AsFormPatchHandle["getPatch"];
    },
    get optionalMode() {
      return form.handle.optional.mode.value;
    },
    get edit() {
      return form.handle.optional.edit.value;
    },
  });
  let element: HTMLFormElement | null = null;
  let running = false;
  function submit(event?: Event) {
    // The rules of the type are checked all the same, those of a `useAsField()` of the app are not:
    // it is not on the page.
    if (!running) {
      console.warn(
        "[atscript-ui] submit() of a form that is not on the page: render <AsForm form={form}>, " +
          "or your fields inside <AsFormRoot form={form}>.",
      );
    }
    return form.onSubmit(event);
  }
  return {
    submit: () => submit(),
    action: form.invokeAction,
    // A reset gives the fields new inputs: the focus goes from the old one to the first of them.
    reset: () => resetKeepingFocus(() => writeAtOnce(form.reset), element),
    revert: () => resetKeepingFocus(() => writeAtOnce(form.revert), element),
    clearErrors: form.clearErrors,
    setErrors: form.setErrors,
    dismissError: form.dismissError,
    dismissFormError: form.dismissFormError,
    getPatch,
    getChanges,
    isDirtyPath,
    ...rebasesOf<TFormData>(form as unknown as Form, def),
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
        submit(event.nativeEvent);
      },
    },
    [CORE]: {
      id: ++lastId,
      form: form as unknown as Form,
      unit: {
        start() {
          if (DEV && running) {
            console.error(
              "[atscript-ui] One form is on the page twice: a handle of `useAsForm` belongs to one " +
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
      readAll: () => ({ ...state }),
    },
  };
}
