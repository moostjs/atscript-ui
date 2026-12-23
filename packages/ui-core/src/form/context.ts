import type { TOptionalMode, UiT, UserTextT } from "@atscript/ui";
import type { ComputedRef } from "../reactivity";
import type { AsFormPatchHandle } from "./form-patch";
import type { TAsChangeType, TFormState } from "./types";

/** A field's flag: a plain boolean when nothing can change it. */
export type Flag = boolean | ComputedRef<boolean>;

/** A form as the units inside it take it: one stable object per form, which a framework hands down through its context. */
export interface FormHandle {
  state: TFormState;
  /** The form-data container `{ value: domainData }`. */
  data: ComputedRef<unknown>;
  /**
   * What to show of {@link data}: before the form's first start with the values its computed
   * fields (`@ui.form.fn.value`) will write, so that the first render has them. Never written to.
   * Default: the data.
   */
  shownData?: ComputedRef<unknown>;
  /** The app's own context object of the form. */
  context: ComputedRef<unknown>;
  /** Reports a committed change: dismisses the errors it outdates and tells the app. */
  change: (type: TAsChangeType, path: string, value: unknown) => void;
  optional: {
    /** The form's optional mode; `undefined` for the app-wide default. */
    mode: ComputedRef<TOptionalMode | undefined>;
    /** Whether the form edits a stored record (`FormDef.edit`). */
    edit: ComputedRef<boolean>;
    /** The paths it may leave empty (`keptPaths`). */
    kept: ComputedRef<ReadonlySet<string>>;
  };
  /** Change tracking; `undefined` when it is off. */
  patch?: AsFormPatchHandle;
  /** The app's UI texts. */
  t: UiT;
  /**
   * The domain data with the type's `@normalize.*` applied, as a submit validates it: what the
   * live rules read as `data`. Default: the raw data.
   */
  normalizedData?: ComputedRef<Record<string, unknown>>;
  /** The errors the app or the server raised, by path (dismissed ones left out). */
  errors?: ComputedRef<Record<string, string | undefined> | undefined>;
  /** Dismisses the one of {@link errors} at a path. */
  dismissError?: (path: string) => void;
  /** Gets what the `@ui.form.fn.value` of the field at `path` threw. Default: the console. */
  onError?: (error: unknown, path: string) => void;
  /** The translator of the model's own texts; none when the def's schema was served translated. */
  modelT: () => UserTextT | undefined;
}

/** What a unit can take outside a form: the texts, and no form. */
export type MaybeFormHandle = Partial<FormHandle> & Pick<FormHandle, "t">;

/** A position in the form's tree: one stable object per structured field, which hands it to the fields inside it. */
export interface FieldScope {
  /** The absolute path of the position (`""` at the root): what the paths of the fields inside start with. */
  path: ComputedRef<string>;
  /** The disabled / read-only state of the structured fields around it. */
  lock?: { disabled: Flag; readonly: Flag };
  /** Whether a field around it is hidden. */
  hidden?: Flag;
  /**
   * Whether the data has another shape here by now, or nothing (an optional object switched off),
   * until the framework unmounts the fields: what they compute (`@ui.form.fn.value`) is not written any more.
   */
  gone?: Flag;
}
