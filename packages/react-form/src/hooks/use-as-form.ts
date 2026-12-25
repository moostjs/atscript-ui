import { use, useCallback, useInsertionEffect, useLayoutEffect, useState } from "react";
import type { TAtscriptAnnotatedType, TAtscriptDataType } from "@atscript/typescript/utils";
import {
  createFormDef,
  deepClone,
  deepEqual,
  type ClientFactory,
  type CreateFormDefOptions,
  type FormDef,
  type TOptionalMode,
} from "@atscript/ui";
import {
  createAsFormDef as createCoreFormDef,
  createForm,
  isSameForm,
  type TAsChangeType,
  type TAsFormError,
  type TFormState,
} from "@atscript/ui-core/form";
import { reactive } from "@atscript/ui-core/reactivity";
import { FormContext, useFormContext } from "./context";
import { coreOf, createFormHandle, type AsFormHandle, type AsFormState } from "./form-handle";
import { refuseFrozen, sayWhenEdited, useKnowsEdits, useSaysWhenNew } from "./dev-checks";
import { useAsUnitTexts } from "./use-as-locale";
import { storeOf, type AsNestedSectionsStore } from "./sections-store";
import type { OrUndefined } from "../or-undefined";
import { isEdited, remember, useSame } from "./same";
import { useLatest } from "./use-latest";
import { createLive, report, useTracked, writeAtOnce } from "./use-tracked";

/** `createAsFormDef`'s result for a type: the form's definition, and its data in a container. */
export interface AsFormDefOf<T extends TAtscriptAnnotatedType> {
  def: ReturnType<typeof createCoreFormDef<T>>["def"];
  formData: { value: TAtscriptDataType<T> };
}

/**
 * The definition of a form and its data, for a compiled `.as` type: `formData.value` has the
 * defaults of a new form. The form edits `formData` in place, so make both once, outside of the
 * component or in its state. In a component `useAsFormDef` does it.
 *
 * The type of `formData` is that of the filled form: a required number, date or reference without
 * a default is not there until the user has filled it.
 *
 * `context`: what `@ui.form.fn.value` reads as its context while the defaults are made. `options`:
 * those of `createFormDef`, such as `mode: "edit"` for a form that edits a stored record.
 */
export const createAsFormDef = createCoreFormDef as <T extends TAtscriptAnnotatedType>(
  type: T,
  context?: Record<string, unknown>,
  options?: CreateFormDefOptions,
) => AsFormDefOf<T>;

export interface UseAsFormDefOptions<TFormData> extends OrUndefined<CreateFormDefOptions> {
  /**
   * The data to edit, such as a record from the server. The form gets a copy. When other data
   * comes later, it replaces what the form holds. Left out: the defaults of a new form.
   */
  data?: TFormData;
  /** What `@ui.form.fn.value` reads as its context while the defaults of a new form are made. */
  context?: Record<string, unknown> | undefined;
  /**
   * What the data belongs to, for a type that is read again, in another language for example: with
   * the same key as before, and the same name and fields of the type, another `type` keeps the
   * data, with what the user typed. Left out, another `type` always starts with new data.
   *
   * Name the source and the record in it, such as `"https://a.example/orders/1"`: two servers can
   * each have a "Login" with the same fields, and a password is for one of them.
   */
  dataKey?: string | number | undefined;
}

/**
 * The definition of a form and its data, made once for the component from a compiled `.as` type,
 * and again when `type` is another one: then the data is new, too, unless `dataKey` says it is
 * that of the last type. Another `mode`, `metaFields` or `versionColumn` makes the definition
 * again and keeps the data. `def` and `formData` go into `useAsForm` or `<AsForm>`.
 *
 * ```tsx
 * const { def, formData } = useAsFormDef(OrderForm, { data: order, mode: "edit" });
 * return <AsForm def={def} formData={formData} types={types} onSubmit={save} />;
 * ```
 */
export function useAsFormDef<T extends TAtscriptAnnotatedType>(
  type: T,
  options: UseAsFormDefOptions<AsFormDefOf<T>["formData"]["value"]> = {},
): AsFormDefOf<T> {
  const { data, dataKey } = options;
  const defOptions = defOptionsOf(options);
  const [held, setHeld] = useState(() => makeFormDef(type, options));
  let made = held;
  if (held.type !== type) {
    made = makeFormDef(type, options);
    const isKept = dataKey !== undefined && dataKey === held.dataKey;
    if (isKept && type.id && isSameForm(held.form.def, made.form.def)) {
      const { formData } = held.form;
      made = { ...held, type, defOptions, form: { def: made.form.def, formData } };
    }
    setHeld(made);
  } else if (!deepEqual(held.defOptions, defOptions)) {
    const def = createFormDef(type, defOptions) as typeof held.form.def;
    made = { ...held, defOptions, form: { def, formData: held.form.formData } };
    setHeld(made);
  }
  const { form, load } = made;
  const { formData } = form;
  useInsertionEffect(() => void toLoad.set(formData, () => load(data)), [formData, load, data]);
  useLayoutEffect(() => loadNow(formData), [formData, load, data]);
  return form;
}

/**
 * The data of the last render, by the container it goes into. The effects of `<AsForm>` run before
 * those of the component with `useAsFormDef`, so the form takes it from here, in its own order.
 */
const toLoad = new WeakMap<object, () => void>();

function loadNow(formData: object | undefined): void {
  const load = formData && toLoad.get(formData);
  if (!load) return;
  toLoad.delete(formData);
  writeAtOnce(load);
}

/** What the definition is made with; the rest is about the data. */
const defOptionsOf = ({
  mode,
  versionColumn,
  metaFields,
}: UseAsFormDefOptions<unknown>): CreateFormDefOptions => ({ mode, versionColumn, metaFields });

function makeFormDef<T extends TAtscriptAnnotatedType>(
  type: T,
  options: UseAsFormDefOptions<AsFormDefOf<T>["formData"]["value"]>,
) {
  const { data: initial, context, dataKey } = options;
  const defOptions = defOptionsOf(options);
  const form =
    initial === undefined
      ? createAsFormDef(type, context, defOptions)
      : ({
          def: createFormDef(type, defOptions),
          formData: reactive({ value: deepClone(initial) }),
        } as unknown as AsFormDefOf<T>);
  let loaded = remember(initial);
  function load(next: typeof initial) {
    // One with the same content is no other data: `data: { … }` makes one at every render.
    if (next === loaded || (deepEqual(next, loaded) && !isEdited(loaded))) return;
    loaded = remember(next);
    if (next === undefined) return;
    form.formData.value = deepClone(next);
    sayWhenEdited(form.formData);
  }
  return { type, dataKey, defOptions, form, load };
}

export interface UseAsFormOptions<TFormData = unknown, TFormContext = unknown> {
  /** The form's definition, from `useAsFormDef` or `createAsFormDef`. */
  def: FormDef;
  /**
   * The `formData` of `useAsFormDef` or `createAsFormDef`: a container `{ value }` of the data,
   * which the form edits in place, so it has to be the same object from render to render. Left
   * out: the form keeps its own, empty to begin with.
   */
  formData?: { value: TFormData } | undefined;
  /** An object of your own for the form's rules and functions (`context` in `@ui.form.fn.*`). */
  formContext?: TFormContext;
  /** When fields show their errors before the first submit. Default `"on-change"`. */
  firstValidation?: TFormState["firstValidation"] | undefined;
  /**
   * Errors by path, such as a server's answer; `__form` for the form's own. Each hides when its
   * field is edited. A new object shows them again.
   */
  errors?: Record<string, string | undefined> | undefined;
  /** How the form's pickers reach their dictionaries. Default: the app-wide factory. Read once. */
  clientFactory?: ClientFactory | undefined;
  /** Whether sections start open, also those that appear later. Ignored with `sections`. */
  defaultOpenSections?: boolean | undefined;
  /** The open sections, for a page with its own "Expand all": `createAsNestedSectionsStore()`. Read once. */
  sections?: AsNestedSectionsStore | undefined;
  /**
   * How optional inputs are offered: `"business"`, a plain input, or `"technical"`, with "Not
   * set" and an unset button. Default: `setDefaultOptionalMode`, else `"business"`. A field's
   * `@ui.form.optionalMode` wins. Read when a field mounts.
   */
  optionalMode?: TOptionalMode | undefined;
  /** Locks the form, while a request runs for example: no input, no submit, and an overlay. */
  loading?: boolean | undefined;
  /** Tracks what differs from the loaded data: `isDirty`, `changes`, `getPatch`, `revert`. Read once. */
  trackChanges?: boolean | undefined;
  /** The data is valid. It comes normalized (`@normalize.*`), as the server will check it. */
  onSubmit?: ((data: TFormData) => void) | undefined;
  /** A submit was refused. */
  onError?: ((errors: TAsFormError[]) => void) | undefined;
  /** An action button was pressed (`@ui.form.action`). The data is not validated. */
  onAction?: ((name: string, data: TFormData) => void) | undefined;
  /** An action was run that the form's type does not declare. */
  onUnsupportedAction?: ((name: string, data: TFormData) => void) | undefined;
  /**
   * The user finished a change: left an edited input, added or removed a row, switched a variant.
   * It is told after the fact: the form keeps its own data, so ignoring it undoes nothing.
   */
  onChange?:
    | ((type: TAsChangeType, path: string, value: unknown, formData: TFormData) => void)
    | undefined;
}

/**
 * Makes a form and returns its handle, the same object on every render. `<AsForm form={form}>`
 * renders it with our components, `<AsFormRoot form={form}>` with yours; one of them has to, as
 * the form runs only while it is on the page.
 */
export function useAsForm<TFormData = unknown, TFormContext = unknown>(
  options: UseAsFormOptions<TFormData, TFormContext>,
): AsFormHandle<TFormData, TFormContext> {
  const { def, formContext: context, formData, ...others } = options;
  const { onSubmit, onError, onAction, onUnsupportedAction, onChange, ...rest } = others;
  // Those of the last render also for a submit in a layout effect of it.
  const handlers = useLatest({ onSubmit, onError, onAction, onUnsupportedAction, onChange });
  useSaysWhenNew(formData, `\`formData\` ${ANOTHER_EACH_RENDER}`);
  useSaysWhenNew(def, `\`def\` ${ANOTHER_EACH_RENDER}`);
  useSaysWhenNew(
    options.errors,
    "`errors` is another object at every render, which shows an error again that the user has " +
      "dealt with. Keep the server's answer in state, and hand that on.",
  );
  const formContext = useSame(context);
  const live = useLiveOptions({ def, formContext, ...rest, formData });
  const texts = useAsUnitTexts();
  const enclosing = use(FormContext);
  const [handle] = useState(() =>
    createFormHandle(
      createForm<{ value: TFormData }, TFormContext>(
        {
          def: () => live.def,
          // The app's own object, made reactive in case it is not.
          formData: () => {
            if (!live.formData) return undefined;
            refuseFrozen(live.formData);
            return reactive(live.formData) as { value: TFormData };
          },
          formContext: () => live.formContext,
          firstValidation: () => live.firstValidation,
          errors: () => live.errors,
          clientFactory: () => live.clientFactory,
          defaultOpenSections: () => live.defaultOpenSections,
          optionalMode: () => live.optionalMode,
          loading: () => live.loading,
          trackChanges: () => live.trackChanges,
          emits: {
            submit: (data) => handlers.current.onSubmit?.(data),
            error: (errors) => handlers.current.onError?.(errors),
            action: (name, data) => handlers.current.onAction?.(name, data),
            unsupportedAction: (name, data) => handlers.current.onUnsupportedAction?.(name, data),
            change: (type, path, value, data) =>
              handlers.current.onChange?.(type, path, value, data),
          },
        },
        // The sections of a form around this one are not its own: other paths, another root.
        {
          texts,
          onFunctionError: report,
          clientFactory: enclosing?.clientFactory,
          sections: storeOf(options.sections),
        },
      ),
      {
        def: () => live.def,
        loading: () => live.loading === true,
        clientFactory: options.clientFactory ?? enclosing?.clientFactory,
      },
    ),
  );
  const [isDirty] = useState(() => () => handle.getState().isDirty);
  useKnowsEdits(formData, isDirty);
  return handle;
}

/**
 * `useLive` for the options of a form. What comes in one render is written at once, and in this
 * order: new data is read by its own definition; whether the user had changed the last data is
 * found out with the context that had; and an error of the server for new data comes after it, as
 * a change of the data hides the error.
 */
function useLiveOptions<T extends Pick<UseAsFormOptions, "def" | "formData" | "optionalMode">>(
  options: T,
): T {
  const [live] = useState(() => createLive(options));
  useLayoutEffect(() =>
    writeAtOnce(() => {
      const { def, optionalMode, formData } = options;
      Object.assign(live.props, { def, optionalMode, formData });
      loadNow(formData);
      live.set(options);
    }),
  );
  return live.props;
}

const ANOTHER_EACH_RENDER =
  "is another object at every render, so the form starts over each time and loses what was typed. " +
  "Make it once: `const { def, formData } = useAsFormDef(type)`.";

/** The handle of the form around the caller, for its functions: see {@link AsFormHandle}. */
export function useAsFormContext<TFormData = unknown, TFormContext = unknown>(): AsFormHandle<
  TFormData,
  TFormContext
> {
  return useFormContext("useAsFormContext").handle as AsFormHandle<TFormData, TFormContext>;
}

/**
 * What a form shows, as plain values. With `select` the component renders again only when the
 * selected value changes:
 *
 * ```tsx
 * const isDirty = useAsFormState((state) => state.isDirty, form);
 * ```
 *
 * `form`: its handle; left out, the form around the component.
 */
export function useAsFormState<TFormData = unknown, TFormContext = unknown>(
  select?: undefined,
  form?: AsFormHandle<TFormData, TFormContext>,
): AsFormState<TFormData, TFormContext>;
export function useAsFormState<R, TFormData = unknown, TFormContext = unknown>(
  select: (state: AsFormState<TFormData, TFormContext>) => R,
  form?: AsFormHandle<TFormData, TFormContext>,
): R;
export function useAsFormState(
  select?: (state: AsFormState) => unknown,
  form?: AsFormHandle,
): unknown {
  const around = use(FormContext);
  const handle = form ?? around?.handle;
  if (!handle)
    throw new Error(
      "[atscript-ui] useAsFormState needs a form: pass its handle, or call it inside.",
    );
  const { state, readAll } = coreOf(handle);
  const read = useCallback(() => {
    const said = select ? select(state) : state;
    return said === state ? readAll() : said;
  }, [select, state, readAll]);
  return useTracked(read);
}
