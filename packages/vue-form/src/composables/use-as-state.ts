import {
  computed,
  inject,
  nextTick,
  provide,
  reactive,
  shallowRef,
  toValue,
  watchEffect,
  type ComputedRef,
  type MaybeRef,
} from "vue";
import { displayValue, type ClientFactory } from "@atscript/ui";
import { FORM_CONTEXT_KEY, FORM_DATA_KEY, FORM_STATE_KEY } from "./internal-keys";
import type { TAsFormError, TFormFieldRegistration, TFormState } from "@atscript/ui-core/form";
import { useAsTexts } from "./use-as-locale";
import { CLIENT_FACTORY_KEY } from "./use-as-value-help";
import { useValueHelpTexts } from "./use-value-help-texts";

/** A value as itself: a scalar written out, `""` for none (or an object). */
function plainText(value: unknown): string {
  if (value === null || value === undefined || typeof value === "object") return "";
  return String(value as string | number | boolean);
}

/**
 * The form's validator, run by a submit. Returns `Record<path, message>`
 * (empty = passed). It judges the fields `<AsField>` renders; the rules a
 * control registers through `useAsField` run beside it.
 */
export type TFormSubmitValidator = () => Record<string, string>;

/**
 * A registration whose rule is the form validator's verdict on its field
 * (`<AsField>`'s): a submit running that validator leaves it out.
 */
export interface TValidatedRegistration extends TFormFieldRegistration {
  validated?: boolean;
}

export interface UseAsStateReturn {
  formState: TFormState;
  clearErrors: () => void;
  reset: () => Promise<void>;
  submit: () => true | TAsFormError[];
  setErrors: (errors: Record<string, string>) => void;
  /** Drops the message `setErrors` set on the fields at `paths`; the other fields keep theirs. */
  clearErrorsAt: (paths: ReadonlySet<string>) => void;
  /**
   * What every registered field DISPLAYS right now, keyed by path
   * (`callbacks.getError` per field; fields without the callback are
   * skipped). Recomputes when any field's displayed error changes and on
   * register/unregister — the live source for error-count badges.
   */
  liveErrors: ComputedRef<Record<string, string>>;
  /** Paths of all currently registered (mounted) fields. */
  registeredPaths: ComputedRef<Set<string>>;
}

export function useAsState<TFormData, TContext>(opts: {
  formData: MaybeRef<TFormData>;
  formContext?: MaybeRef<TContext>;
  firstValidation?: MaybeRef<TFormState["firstValidation"] | undefined>;
  /**
   * The form's validator: a submit runs it, then the rules of every
   * registered field it does not judge (a control's own `useAsField` rules).
   * Without it, a submit runs every registered field's rules.
   */
  submitValidator?: TFormSubmitValidator;
  /**
   * The client factory dictionary texts are read with (`formState.displayText`):
   * the form's. Default: the one the form's pickers use — provided above it
   * (`CLIENT_FACTORY_KEY`), else the app-wide one.
   */
  clientFactory?: ClientFactory;
}): UseAsStateReturn {
  const fieldsById = new Map<symbol, TValidatedRegistration>();
  // Bumped on register/unregister so the aggregation computeds below see
  // mounts/unmounts. `fieldsById` itself stays a plain Map — per-edit
  // reactivity flows through each field's `getError`/`path` (cached computed
  // reads), not through Map mutation.
  const fieldsRevision = shallowRef(0);

  // Stable functions — outside computed to avoid re-creation on reactivity ticks
  const register = (id: symbol, registration: TFormFieldRegistration) => {
    fieldsById.set(id, registration);
    fieldsRevision.value++;
    // Fields mounted after the first failed submit start "fresh": live
    // validation stays suppressed until the user edits the field or the
    // next submit fires. Without this, a newly-added array item lights up
    // every required field in red the moment it's rendered.
    if (formState.firstSubmitHappened) {
      formState.freshFields.add(id);
    }
  };
  const unregister = (id: symbol) => {
    fieldsById.delete(id);
    fieldsRevision.value++;
    formState.freshFields.delete(id);
  };

  // The words a value shows as — one rule (`displayValue`), the dictionary read the way the
  // form's pickers read it.
  const texts = useValueHelpTexts(
    opts.clientFactory ?? inject(CLIENT_FACTORY_KEY, null) ?? undefined,
  );
  const { t } = useAsTexts();
  const displayText: TFormState["displayText"] = (field, value, o) =>
    displayValue(o ?? {}, value, {
      siblingText: o?.siblingText,
      valueText: () => texts.text(field, value),
      t,
    }) ?? plainText(value);

  // Reactive object — properties are mutated in-place so Vue's fine-grained
  // reactivity only invalidates dependents that read the specific changed property
  // (e.g. firstSubmitHappened), instead of every consumer on every tick.
  const formState = reactive<TFormState>({
    firstSubmitHappened: false,
    firstValidation: toValue(opts.firstValidation) ?? "on-change",
    freshFields: new Set<symbol>(),
    register,
    unregister,
    displayText,
  });

  // Sync firstValidation from opts (may be a ref)
  watchEffect(() => {
    const v = toValue(opts.firstValidation) ?? "on-change";
    if (formState.firstValidation !== v) formState.firstValidation = v;
  });

  provide(FORM_STATE_KEY, formState);
  provide(
    FORM_DATA_KEY,
    computed(() => toValue(opts.formData)),
  );
  provide(
    FORM_CONTEXT_KEY,
    computed(() => (opts.formContext ? toValue(opts.formContext) : undefined)),
  );

  function clearErrors() {
    formState.firstSubmitHappened = false;
    formState.freshFields.clear();
    for (const reg of fieldsById.values()) {
      reg.callbacks.clearErrors();
    }
  }

  async function reset() {
    for (const reg of fieldsById.values()) {
      reg.callbacks.reset();
    }
    await nextTick();
    clearErrors();
  }

  function submit(): true | TAsFormError[] {
    formState.firstSubmitHappened = true;
    // A submit applies to every currently-registered field — they're no
    // longer "fresh" past this point, regardless of whether validation
    // passes or fails.
    formState.freshFields.clear();
    if (formState.firstValidation === "none") return true;

    // One flow: the form's validator, then the rules of every registered field it does not
    // judge — `<AsField>`'s rule is its verdict, a control's own `useAsField` rules are not.
    // A path keeps its first error.
    const errors: Record<string, string> = { ...opts.submitValidator?.() };
    for (const reg of fieldsById.values()) {
      if (opts.submitValidator && reg.validated) continue;
      const result = reg.callbacks.validate();
      const path = reg.path();
      if (result !== true && errors[path] === undefined) errors[path] = result as string;
    }
    const entries = Object.entries(errors);
    if (entries.length === 0) return true;
    setErrors(errors);
    return entries.map(([path, message]) => ({ path, message }));
  }

  function setErrors(errors: Record<string, string>) {
    for (const reg of fieldsById.values()) {
      const p = reg.path();
      reg.callbacks.setExternalError(errors[p]);
    }
  }

  function clearErrorsAt(paths: ReadonlySet<string>) {
    for (const reg of fieldsById.values()) {
      if (paths.has(reg.path())) reg.callbacks.setExternalError(undefined);
    }
  }

  // What every mounted field displays right now. Reading `getError()` inside
  // the computed subscribes it to each field's cached error computed, so it
  // recomputes exactly when a display changes (and on mount/unmount via the
  // revision). Two registrations on one path (e.g. a custom field adding a
  // rule beside its AsField) collapse to one entry — the badge counts paths,
  // not rules, and an erroring path counts once either way.
  const liveErrors = computed<Record<string, string>>(() => {
    void fieldsRevision.value;
    const errors: Record<string, string> = {};
    for (const reg of fieldsById.values()) {
      const msg = reg.callbacks.getError?.();
      if (msg) errors[reg.path()] = msg;
    }
    return errors;
  });

  // `path()` reads each field's (reactive) absolute path, so the set also
  // tracks path changes (array reorders), not just mounts/unmounts.
  const registeredPaths = computed<Set<string>>(() => {
    void fieldsRevision.value;
    const paths = new Set<string>();
    for (const reg of fieldsById.values()) {
      paths.add(reg.path());
    }
    return paths;
  });

  return {
    clearErrors,
    reset,
    submit,
    setErrors,
    clearErrorsAt,
    formState,
    liveErrors,
    registeredPaths,
  };
}
