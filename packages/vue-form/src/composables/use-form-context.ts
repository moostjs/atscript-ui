import type { TAtscriptAnnotatedType } from "@atscript/typescript/utils";
import type { TFieldEvaluated, TFnScope } from "@atscript/ui-fns";
import {
  createFormData,
  createFormValueResolver,
  getByPath as _getByPath,
  joinPath as _joinPath,
  setByPath as _setByPath,
} from "@atscript/ui";
import type { TFormState } from "./types";
import { computed, inject, provide, unref, type ComputedRef } from "vue";
import {
  FORM_CONTEXT_KEY,
  FORM_STATE_KEY,
  LOCK_KEY,
  PATH_PREFIX_KEY,
  ROOT_DATA_KEY,
  UNION_CONTEXT_KEY,
} from "./internal-keys";
import type { TAsUnionContext } from "../components/types";
import { useAsTexts } from "./use-as-locale";

const EMPTY_PREFIX = computed(() => "");

/**
 * Unified injection composable for as-* components. Consolidates form
 * state, root data, and path prefix into a single call with shared
 * helpers.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function useFormContext<TFormData = any, TFormContext = any>(componentName: string) {
  // ── Form state (with throw guard) ─────────────────────────
  const _formState = inject(FORM_STATE_KEY);
  if (!_formState) {
    throw new Error(`${componentName} must be used inside an AsForm component`);
  }
  const formState: TFormState = _formState;

  // ── Root form data ─────────────────────────────────────────
  const rootData = inject(ROOT_DATA_KEY) as ComputedRef<TFormData> | undefined;
  if (!rootData) {
    throw new Error(`${componentName} must be used inside an AsForm component (missing root data)`);
  }
  const rootFormData = () => rootData.value as Record<string, unknown>;

  // ── Path prefix ───────────────────────────────────────────
  const pathPrefix = inject(PATH_PREFIX_KEY, EMPTY_PREFIX);

  // ── Form context (separate injection — decoupled from formState) ──
  const _formContext = inject(FORM_CONTEXT_KEY) as
    | ComputedRef<TFormContext | undefined>
    | undefined;
  const formContext = computed(() => (_formContext?.value ?? {}) as Record<string, unknown>);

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
  const { t } = useAsTexts();
  function buildScope(v?: unknown, entry?: TFieldEvaluated): TFnScope {
    const rd = rootFormData();
    return { v, data: rd.value as Record<string, unknown>, context: formContext.value, entry, t };
  }

  return {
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

function capitalize(s: string): string {
  return s.length === 0 ? s : s[0].toUpperCase() + s.slice(1);
}

/** Split a label into base + optional `#N` suffix for two-part rendering. */
export function formatIndexedLabelParts(
  label: string | undefined,
  arrayIndex: number | undefined,
): { base: string; suffix?: string } | undefined {
  const base = label ? capitalize(label) : "";
  if (arrayIndex === undefined) {
    return base ? { base } : undefined;
  }
  return { base, suffix: `#${arrayIndex + 1}` };
}

/**
 * Whether the structured field being rendered is locked — disabled or read-only,
 * its own or an ancestor's: the state `<AsField>` hands to the fields inside a
 * structured field. Its value cannot change through it: the one lock reader of
 * `useAsArray`, `useAsTuple`, `useAsUnion` and `useAsOptionalField`.
 */
export function useInheritedLock(): ComputedRef<boolean> {
  const lock = inject(LOCK_KEY, undefined);
  return computed(() => !!lock && (unref(lock.disabled) || unref(lock.readonly)));
}
