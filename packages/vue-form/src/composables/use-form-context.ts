import type { TAtscriptAnnotatedType } from "@atscript/typescript/utils";
import type { TFieldEvaluated, TFnScope } from "@atscript/ui-fns";
import {
  createFormData,
  createFormValueResolver,
  getByPath as _getByPath,
  joinPath as _joinPath,
  setByPath as _setByPath,
} from "@atscript/ui";
import type { FieldScope, FormHandle, MaybeFormHandle, TFormState } from "@atscript/ui-core/form";
import { computed, inject, provide, unref, type ComputedRef } from "vue";
import {
  CHANGE_HANDLER_KEY,
  FORM_CONTEXT_KEY,
  FORM_OPTIONAL_KEY,
  FORM_PATCH_KEY,
  FORM_STATE_KEY,
  HIDDEN_KEY,
  LOCK_KEY,
  PATH_PREFIX_KEY,
  ROOT_DATA_KEY,
  UNION_CONTEXT_KEY,
} from "./internal-keys";
import type { TAsUnionContext } from "../components/types";
import { useAsTexts } from "./use-as-locale";
import { useAsModelTexts } from "./use-as-model-texts";

const EMPTY_PREFIX = computed(() => "");

/** The form around the caller, put together from the injection keys; outside a form, its texts alone. */
export function useFormHandle(): MaybeFormHandle {
  return {
    state: inject(FORM_STATE_KEY, undefined),
    data: inject(ROOT_DATA_KEY, undefined),
    context: inject(FORM_CONTEXT_KEY, undefined),
    change: inject(CHANGE_HANDLER_KEY, undefined),
    optional: inject(FORM_OPTIONAL_KEY, undefined),
    // Absent when `track-changes` is off: `useAsFormPatch()` would throw.
    patch: inject(FORM_PATCH_KEY, undefined),
    t: useAsTexts().t,
    modelT: useAsModelTexts(),
  };
}

/** The caller's position in the form's tree. */
export function useFieldScope(): FieldScope {
  return {
    path: inject(PATH_PREFIX_KEY, EMPTY_PREFIX),
    lock: inject(LOCK_KEY, undefined),
    hidden: inject(HIDDEN_KEY, undefined),
  };
}

/**
 * The form context of an as-* component: the form, its position, and helpers over both.
 * Throws outside a form.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function useFormContext<TFormData = any, TFormContext = any>(componentName: string) {
  const maybeForm = useFormHandle();
  if (!maybeForm.state) {
    throw new Error(`${componentName} must be used inside an AsForm component`);
  }
  if (!maybeForm.data) {
    throw new Error(`${componentName} must be used inside an AsForm component (missing root data)`);
  }
  const form = maybeForm as FormHandle;
  const scope = useFieldScope();
  const formState: TFormState = form.state;
  const rootData = form.data as ComputedRef<TFormData>;
  const rootFormData = () => rootData.value as Record<string, unknown>;

  // ── Path prefix ───────────────────────────────────────────
  const pathPrefix = scope.path;

  // ── Form context ──────────────────────────────────────────
  const context = form.context as ComputedRef<TFormContext | undefined>;
  const formContext = computed(() => (context.value ?? {}) as Record<string, unknown>);

  // ── Path-join utility (reactive — returns ComputedRef) ────
  function joinPath(segment: string | (() => string)): ComputedRef<string> {
    return computed(() =>
      _joinPath(pathPrefix.value, typeof segment === "function" ? segment() : segment),
    );
  }

  // ── Path-build utility (non-reactive — plain function) ───
  function buildPath(segment: string): string {
    return _joinPath(pathPrefix.value, segment);
  }

  // ── Path-aware data access (closure over rootFormData) ──────
  function getByPath(path: string): unknown {
    return _getByPath(rootFormData(), path);
  }

  function setByPath(path: string, value: unknown): void {
    _setByPath(rootFormData(), path, value);
  }

  // ── Empty-form value ───────────────────────────────────────
  // The value the empty-form preparation (`createFormData`) gives `type`:
  // annotation defaults included, `@ui.form.fn.value` read against the
  // form's current data and context; an added date input starts unset
  // (`added`). `needsValue`: only the value shows what was added — an
  // optional field switched on, an optional union's variant, an array's
  // union item (its variant is read off the value) — so a date keeps its `0`.
  function emptyValueOf(type: TAtscriptAnnotatedType, needsValue = false): unknown {
    const resolver = createFormValueResolver(
      rootFormData().value as Record<string, unknown>,
      formContext.value,
    );
    return createFormData(type, resolver, { added: !needsValue }).value;
  }

  // ── Scope builder ───────────────────────────────────────────
  // `t`: the app's texts (fns translate with it; their text results too).
  const { t } = form;
  function buildScope(v?: unknown, entry?: TFieldEvaluated): TFnScope {
    const rd = rootFormData();
    return { v, data: rd.value as Record<string, unknown>, context: formContext.value, entry, t };
  }

  return {
    form,
    scope,
    formState,
    rootFormData,
    pathPrefix,
    formContext,
    joinPath,
    buildPath,
    getByPath,
    setByPath,
    emptyValueOf,
    buildScope,
  };
}

/**
 * Consume and clear the union context injection.
 *
 * Structured components (object, tuple, array, field-shell) call this to
 * read the union context provided by `AsUnion` and immediately clear it
 * so nested children don't inherit it.
 */
export function useAsUnionVariant(): TAsUnionContext | undefined {
  const unionCtx = inject(UNION_CONTEXT_KEY, undefined);
  provide(UNION_CONTEXT_KEY, undefined);
  return unionCtx;
}

/**
 * Whether the position is locked: the structured field being rendered — disabled or read-only,
 * its own or an ancestor's: the state `<AsField>` hands to the fields inside a
 * structured field. Its value cannot change through it: the one lock reader of
 * `useAsArray`, `useAsTuple`, `useAsUnion` and `useAsOptionalField`.
 */
export function isLocked({ lock }: FieldScope): ComputedRef<boolean> {
  return computed(() => !!lock && (unref(lock.disabled) || unref(lock.readonly)));
}
