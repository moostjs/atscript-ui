import {
  hasFieldMeta,
  resolveFieldProp,
  UI_FORM_FN_HIDDEN,
  UI_FORM_HIDDEN,
  type FormFieldDef,
  type TResolveOptions,
} from "@atscript/ui";
import { buildFieldEntry, type TFnScope } from "@atscript/ui-fns";
import { computed, toValue, type ComputedRef, type MaybeRefOrGetter } from "../reactivity";
import type { FieldScope, FormHandle } from "./context";
import { createFieldAccess } from "./field-access";
import { isUnloadedRow } from "./optional-field";

/**
 * Shared inert scope for static-only resolution — no reactive reads.
 * Module-level singleton (also used by the static path of a field).
 */
export const emptyScope: TFnScope = {
  v: undefined,
  data: {} as Record<string, unknown>,
  context: {} as Record<string, unknown>,
  entry: undefined,
};

/** Options for {@link UseAsFieldScopeReturn.resolveProp}. */
export interface TResolveFieldPropOptions<T> extends TResolveOptions<T> {
  /** Layer the field's evaluated `entry` into the fn scope (display-style fns). */
  withEntry?: boolean;
}

export interface UseAsFieldScopeReturn {
  /** Absolute dotted path of a child field (current prefix + `field.path`). */
  absolutePath: (field: FormFieldDef) => string;
  /**
   * Build the fn scope for a child field — `{ v, data, context }` with `v`
   * read at the field's absolute path. `withEntry` layers the evaluated
   * field `entry` on top (constraint fns take the bare scope; display fns
   * take the entry-carrying scope — mirrors AsField's dual-scope pattern).
   */
  scopeFor: (field: FormFieldDef, opts?: { withEntry?: boolean }) => TFnScope;
  /**
   * Resolve a `fnKey`/`staticKey` annotation pair on a child field,
   * presence-gated like AsField: neither key present → `undefined` without
   * touching reactive state; only the static key present → resolved against
   * the shared inert scope; fn key present → resolved against the full
   * reactive scope.
   */
  resolveProp: <T>(
    field: FormFieldDef,
    fnKey?: string,
    staticKey?: string,
    opts?: TResolveFieldPropOptions<T>,
  ) => T | undefined;
}

/**
 * Child-field scope building + annotation resolution for a renderer that
 * partitions or decorates a structured field's children without rendering each
 * one as a field.
 *
 * Returns plain functions — no internal computeds. Wrap calls in your own
 * `computed` to inherit reactivity over form data.
 */
export function createChildFields(form: FormHandle, scope: FieldScope): UseAsFieldScopeReturn {
  const { buildPath, shownAt, buildScope } = createFieldAccess(form, scope);

  function absolutePath(field: FormFieldDef): string {
    return buildPath(field.path);
  }

  function scopeFor(field: FormFieldDef, opts?: { withEntry?: boolean }): TFnScope {
    const path = absolutePath(field);
    const base = buildScope(shownAt(path));
    return opts?.withEntry ? buildFieldEntry(field, base, path, { modelT: form.modelT() }) : base;
  }

  function resolveProp<T>(
    field: FormFieldDef,
    fnKey?: string,
    staticKey?: string,
    opts?: TResolveFieldPropOptions<T>,
  ): T | undefined {
    const hasFn = fnKey !== undefined && hasFieldMeta(field.prop, fnKey);
    if (!hasFn && (staticKey === undefined || !hasFieldMeta(field.prop, staticKey))) {
      return undefined;
    }
    const scope = hasFn ? scopeFor(field, { withEntry: opts?.withEntry }) : emptyScope;
    return resolveFieldProp<T>(field.prop, fnKey ?? "", staticKey, scope, opts);
  }

  return { absolutePath, scopeFor, resolveProp };
}

/**
 * The currently visible ones of `fields`: static `@ui.form.hidden` presence
 * hides unconditionally; `@ui.form.fn.hidden` is resolved against the
 * field's live fn scope; a related row that the form of a stored record was
 * not given does not show either. Subscribes to form data only when some field
 * is such a row or carries a `fn.hidden` key (`resolveProp`'s presence gate).
 */
export function createVisibleFields(
  form: FormHandle,
  scope: FieldScope,
  fields: MaybeRefOrGetter<FormFieldDef[] | undefined>,
): ComputedRef<FormFieldDef[]> {
  const { resolveProp } = createChildFields(form, scope);
  const { buildPath, getByPath } = createFieldAccess(form, scope);
  const isUnloaded = (field: FormFieldDef) =>
    form.optional.edit.value && isUnloadedRow(field, (path) => getByPath(buildPath(path)));
  return computed(() => {
    const list = toValue(fields);
    const visible: FormFieldDef[] = [];
    if (!list) return visible;
    for (const f of list) {
      if (resolveProp<boolean>(f, UI_FORM_FN_HIDDEN, UI_FORM_HIDDEN, { staticAsBoolean: true })) {
        continue;
      }
      if (!isUnloaded(f)) visible.push(f);
    }
    return visible;
  });
}
