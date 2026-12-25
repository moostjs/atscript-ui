import {
  DEV,
  displayValue,
  FORM_ERROR_KEY,
  omitPaths,
  type ClientFactory,
  type UiTexts,
} from "@atscript/ui";
import { createAskApp, logFormError, type AskApp } from "../ask-app";
import { createValueHelpTexts } from "../locale/value-help-texts";
import {
  computed,
  nextTick,
  reactive,
  shallowRef,
  toValue,
  watchEffect,
  type ComputedRef,
  type MaybeRef,
  type Ref,
  type Unit,
} from "../reactivity";
import type { TAsFormError, TFormFieldRegistration, TFormState } from "./types";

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
  /** The error set on the field that still counts, as the field goes. */
  leftError?: () => string | undefined;
  /** The error the field shows while a rule of it throws: the one before that. */
  errorBefore?: () => string | undefined;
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

export interface FormStateOptions {
  firstValidation?: MaybeRef<TFormState["firstValidation"] | undefined>;
  /**
   * The form's validator: a submit runs it, then the rules of every
   * registered field it does not judge (a control's own `useAsField` rules).
   * Without it, a submit runs every registered field's rules.
   */
  submitValidator?: TFormSubmitValidator;
  /**
   * The client factory dictionary texts are read with (`formState.displayText`):
   * the one the form's pickers use. Default: the app-wide one.
   */
  clientFactory?: ClientFactory;
  /** The app's UI texts. */
  texts: UiTexts;
  /** Asks the rules of the fields. */
  ask?: AskApp;
  /** Whether the form has a field at `path` for the data it holds, on the page or not. */
  hasFieldAt?: (path: string) => boolean;
}

/** The state of a form's fields; while started, it follows a changing `firstValidation`. */
export interface FormState extends UseAsStateReturn, Unit {
  /**
   * Judges what the last submit refused once more, as the data or the form's texts are others now:
   * a field that shows one of its errors, `said`, shows what is true now. Returns the errors that
   * still hold.
   */
  restate: (said: Readonly<Record<string, string>>) => Record<string, string>;
  /**
   * The errors of `setErrors` at paths where no field is on the page, the form's own (`__form`)
   * aside: a field that comes to such a path takes its error. A submit judges anew and drops them.
   */
  unplaced: Readonly<Ref<Record<string, string>>>;
  /** Drops those of {@link unplaced} at `path` and above it. */
  dropUnplaced: (path: string) => void;
  /**
   * What is below `path` is about to be other data (a row or a variant that goes): its errors are
   * dropped, also those of the fields that leave the page for it.
   */
  replaced: (path: string) => void;
}

/** In development: the states created and not started, or stopped again. */
const notStarted = new WeakSet<TFormState>();

/**
 * Reports, in development and once per form, a field that starts before its form: the form takes
 * what the data holds at its own start as loaded, so an earlier change would go missing.
 */
export function checkFormStarted(state: TFormState, path: string): void {
  if (!DEV || !notStarted.delete(state)) return;
  console.error(
    `[atscript-ui] The field "${path || "(root)"}" started before its form. A change made before the form starts counts as loaded data: it is missing from the form's changes and patch. Call the form's start() first, then those of its fields.`,
  );
}

/** The state a form's fields register with: what a submit, a reset and the error counts go through. */
export function createFormState(opts: FormStateOptions): FormState {
  const fieldsById = new Map<symbol, TValidatedRegistration>();
  const { ask = createAskApp(logFormError) } = opts;
  // Bumped on register/unregister so the aggregation computeds below see
  // mounts/unmounts. `fieldsById` itself stays a plain Map — per-edit
  // reactivity flows through each field's `getError`/`path` (cached computed
  // reads), not through Map mutation.
  const fieldsRevision = shallowRef(0);

  /** What the last submit refused and set on the fields; an error of the app is not in it. */
  let refused: Readonly<Record<string, string>> = {};
  const unplaced = shallowRef<Record<string, string>>({});
  function drop(isDropped: (path: string) => boolean) {
    const dropped = Object.keys(unplaced.value).filter(isDropped);
    if (dropped.length > 0) unplaced.value = omitPaths(unplaced.value, new Set(dropped));
  }
  const dropUnplaced = (path: string) => drop((p) => p === path || path.startsWith(`${p}.`));
  /** The paths {@link FormState.replaced} was told of, until the page has the new data. */
  const going = new Set<string>();
  function replaced(path: string) {
    drop((p) => p.startsWith(`${path}.`));
    going.add(path);
    void nextTick(() => going.delete(path));
  }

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
    const path = registration.path();
    const error = unplaced.value[path];
    if (error === undefined) return;
    registration.callbacks.setExternalError(error);
    unplaced.value = omitPaths(unplaced.value, new Set([path]));
  };
  const unregister = (id: symbol) => {
    const field = fieldsById.get(id);
    fieldsById.delete(id);
    fieldsRevision.value++;
    formState.freshFields.delete(id);
    // A field that only left the page (a tab, a step of the app's own) leaves its error behind.
    const error = field?.leftError?.();
    if (!field || !error) return;
    const path = field.path();
    if (registeredPaths.value.has(path) || !opts.hasFieldAt?.(path)) return;
    if ([...going].some((p) => path.startsWith(`${p}.`))) return;
    unplaced.value = { ...unplaced.value, [path]: error };
  };

  // The words a value shows as — one rule (`displayValue`), the dictionary read the way the
  // form's pickers read it.
  const texts = createValueHelpTexts(opts.texts, opts.clientFactory);
  const { t } = opts.texts;
  const displayText: TFormState["displayText"] = (field, value, o) =>
    displayValue(o ?? {}, value, {
      keyText: o?.keyText,
      siblingText: o?.siblingText,
      valueText: () => texts.text(field, value),
      t,
    }) ??
    o?.keyText ??
    plainText(value);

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

  if (DEV) notStarted.add(formState);
  function start() {
    notStarted.delete(formState);
    // Sync firstValidation from opts (may be a ref)
    const stop = watchEffect(() => {
      const v = toValue(opts.firstValidation) ?? "on-change";
      if (formState.firstValidation !== v) formState.firstValidation = v;
    });
    return () => {
      stop();
      if (DEV) notStarted.add(formState);
    };
  }

  function clearErrors() {
    refused = unplaced.value = {};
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
    unplaced.value = {};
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
    if (entries.length === 0) {
      for (const reg of showing(refused)) reg.callbacks.setExternalError(undefined);
      refused = {};
      return true;
    }
    place(errors);
    refused = errors;
    return entries.map(([path, message]) => ({ path, message }));
  }

  /** Each field gets its own of `errors`, and loses the one it had. */
  function place(errors: Record<string, string>) {
    for (const reg of fieldsById.values()) {
      const p = reg.path();
      reg.callbacks.setExternalError(errors[p]);
    }
  }

  function setErrors(errors: Record<string, string>) {
    place(errors);
    refused = {};
    unplaced.value = omitPaths(errors, new Set([...registeredPaths.value, FORM_ERROR_KEY]));
  }

  function clearErrorsAt(paths: ReadonlySet<string>) {
    for (const reg of fieldsById.values()) {
      if (paths.has(reg.path())) reg.callbacks.setExternalError(undefined);
    }
  }

  const ruleOf = (reg: TValidatedRegistration) => `validation of the field "${reg.path()}"`;

  /** The fields that still show what the last submit `said`: one edited since does not. */
  function showing(said: Readonly<Record<string, string>>): TValidatedRegistration[] {
    return [...fieldsById.values()].filter((reg) => {
      const text = said[reg.path()];
      return text !== undefined && refused[reg.path()] === text && shownError(reg) === text;
    });
  }

  function restate(said: Readonly<Record<string, string>>) {
    const paths = Object.keys(said);
    if (paths.length === 0) return {};
    const fields = showing(said);
    let judged = said;
    try {
      judged = opts.submitValidator?.() ?? {};
    } catch {
      // A rule that throws says nothing new, and its field tells of it.
    }
    const now = Object.fromEntries(
      paths.flatMap((path) => (judged[path] === undefined ? [] : [[path, judged[path]]])),
    );
    // A control's own rules are in no validator: they run again.
    for (const reg of fields) {
      if (opts.submitValidator && reg.validated) continue;
      const path = reg.path();
      const result = ask(ruleOf(reg), () => reg.callbacks.validate(), said[path]!);
      if (result !== true) now[path] ??= result as string;
    }
    for (const reg of fields) reg.callbacks.setExternalError(now[reg.path()]);
    // Those of fields that left the page since.
    const left = paths.filter((path) => unplaced.value[path] === said[path] && path in refused);
    if (left.length > 0) {
      const holding = left.flatMap((path) => (path in now ? [[path, now[path]!]] : []));
      unplaced.value = {
        ...omitPaths(unplaced.value, new Set(left)),
        ...Object.fromEntries(holding),
      };
    }
    refused = now;
    return now;
  }

  /** What a rule throws is about its field alone. */
  function shownError(reg: TValidatedRegistration): string | undefined {
    const said = ask<string | undefined | null>(
      ruleOf(reg),
      () => reg.callbacks.getError?.(),
      null,
    );
    return said === null ? reg.errorBefore?.() : said;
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
      const msg = shownError(reg);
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
    restate,
    formState,
    liveErrors,
    registeredPaths,
    unplaced,
    dropUnplaced,
    replaced,
    start,
  };
}
