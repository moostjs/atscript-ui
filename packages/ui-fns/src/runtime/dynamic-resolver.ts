import type { TAtscriptAnnotatedType } from "@atscript/typescript/utils";
import type {
  FieldResolver,
  FormFieldDef,
  TFormEntryOptions,
  TResolveOptions,
  UiT,
  UserTextT,
} from "@atscript/ui";
import {
  UI_FORM_FN_ATTR,
  UI_FORM_FN_DESCRIPTION,
  UI_FORM_FN_HINT,
  UI_FORM_FN_LABEL,
  UI_FORM_FN_OPTIONS,
  UI_FORM_FN_PLACEHOLDER,
  UI_FORM_FN_PREFIX,
  UI_FORM_FN_SUBMIT_TEXT,
  UI_FORM_FN_TITLE,
  UI_TABLE_FN_ATTR,
  UI_TABLE_FN_PREFIX,
  asArray,
  isFieldDisabled,
  isFieldHidden,
  isFieldReadonly,
  optDescription,
  resolveOptions,
  resolveStatic,
} from "@atscript/ui";
import { compileFieldFn, compileTableFn, compileTopFn, scopeT } from "./fn-compiler";
import type { TFieldEvaluated, TFnScope } from "./types";

/** Fn keys that store `[{ name, fn }]` arrays rather than a single fn string. */
const ATTR_FN_KEYS = new Set<string>([UI_FORM_FN_ATTR, UI_TABLE_FN_ATTR]);

/**
 * Fn keys whose result is a text shown to users: a string result that is a
 * text the server translated (an exact match) is shown translated.
 */
const TEXT_FN_KEYS = new Set<string>([
  UI_FORM_FN_TITLE,
  UI_FORM_FN_SUBMIT_TEXT,
  UI_FORM_FN_LABEL,
  UI_FORM_FN_DESCRIPTION,
  UI_FORM_FN_HINT,
  UI_FORM_FN_PLACEHOLDER,
]);

/**
 * Option labels, descriptions and groups through `t` — new option objects only for texts that change
 * (the fn may return objects it shares, e.g. from `context`); the list itself
 * when none does.
 */
function translateOptionTexts(options: TFormEntryOptions[], t: UiT): TFormEntryOptions[] {
  let out: TFormEntryOptions[] | undefined;
  for (let i = 0; i < options.length; i++) {
    const option = options[i]!;
    if (typeof option !== "object" || option === null || typeof option.label !== "string") continue;
    const label = t(option.label);
    const source = optDescription(option);
    const description = source && t(source);
    const group = option.group && t(option.group);
    if (label === option.label && description === source && group === option.group) continue;
    out ??= options.slice();
    out[i] = { ...option, label, ...(description && { description }), ...(group && { group }) };
  }
  return out ?? options;
}

/**
 * A fn result in the app's language: a text result translated by exact
 * match, the texts of computed options too (never their keys: a string
 * option is its own key).
 */
function translateResult(fnKey: string, result: unknown, scope: TFnScope): unknown {
  if (TEXT_FN_KEYS.has(fnKey)) {
    return typeof result === "string" ? scopeT(scope)(result) : result;
  }
  if (fnKey === UI_FORM_FN_OPTIONS && Array.isArray(result)) {
    return translateOptionTexts(result as TFormEntryOptions[], scopeT(scope));
  }
  return result;
}

/** Options for {@link buildFieldEntry}. */
export type TBuildFieldEntryOpts = Partial<
  Pick<TFieldEvaluated, "disabled" | "hidden" | "readonly">
> & {
  /**
   * Translates the texts the model declares (the option labels of `entry.options`): the app's
   * model-text translator (`useAsModelTexts()()`). Omit for the source texts — a served type
   * is translated already. The default boolean labels are worded with the scope's `t`.
   */
  modelT?: UserTextT;
};

/**
 * Dynamic field resolver — extends static resolution with `new Function` compilation
 * for the keys of `@ui.form.fn.*` and `@ui.table.fn.*`.
 *
 * Install via `installDynamicResolver()` from the package index.
 */
export class DynamicFieldResolver implements FieldResolver {
  resolveFieldProp<T>(
    prop: TAtscriptAnnotatedType,
    fnKey: string,
    staticKey: string | undefined,
    scope: object,
    opts?: TResolveOptions<T>,
  ): T | undefined {
    if (ATTR_FN_KEYS.has(fnKey)) {
      return this.resolveAttrFns(prop, fnKey, scope as TFnScope) as T | undefined;
    }
    return resolveAnnotatedProp(
      prop.metadata,
      fnKey,
      staticKey,
      scope as TFnScope,
      compilerOf(fnKey) as CompileFn<T>,
      opts,
    );
  }

  resolveFormProp<T>(
    type: TAtscriptAnnotatedType,
    fnKey: string,
    staticKey: string | undefined,
    scope: object,
    opts?: TResolveOptions<T>,
  ): T | undefined {
    return resolveAnnotatedProp(
      type.metadata,
      fnKey,
      staticKey,
      scope as TFnScope,
      compileTopFn as CompileFn<T>,
      opts,
    );
  }

  hasComputedAnnotations(prop: TAtscriptAnnotatedType): boolean {
    for (const key of prop.metadata.keys()) {
      const k = key as string;
      if (k.startsWith(UI_FORM_FN_PREFIX) || k.startsWith(UI_TABLE_FN_PREFIX)) return true;
    }
    return false;
  }

  private resolveAttrFns(
    prop: TAtscriptAnnotatedType,
    fnKey: string,
    scope: TFnScope,
  ): Record<string, unknown> | undefined {
    const fnAttrs = prop.metadata.get(fnKey as keyof AtscriptMetadata) as unknown;
    if (!fnAttrs) return undefined;

    const result: Record<string, unknown> = {};
    let hasAttrs = false;
    const compile = compilerOf(fnKey);

    for (const item of asArray(fnAttrs)) {
      if (typeof item === "object" && item !== null && "name" in item && "fn" in item) {
        const { name, fn } = item as { name: string; fn: string };
        result[name] = compile(fn)(scope);
        hasAttrs = true;
      }
    }

    return hasAttrs ? result : undefined;
  }
}

// ── Internal resolve logic ───────────────────────────────────

type CompileFn<T> = (fnStr: string) => (scope: TFnScope) => T;

/** The compiler of a field-level fn key: per-cell `(row, ctx, t)` for `ui.table.fn.*`. */
function compilerOf(fnKey: string): CompileFn<unknown> {
  return (
    fnKey.startsWith(UI_TABLE_FN_PREFIX) ? compileTableFn : compileFieldFn
  ) as CompileFn<unknown>;
}

function resolveAnnotatedProp<T>(
  metadata: TAtscriptAnnotatedType["metadata"],
  fnKey: string,
  staticKey: string | undefined,
  scope: TFnScope,
  compileFn: CompileFn<T>,
  opts?: TResolveOptions<T>,
): T | undefined {
  const fnStr = metadata.get(fnKey as keyof AtscriptMetadata);
  if (typeof fnStr === "string") {
    return translateResult(fnKey, compileFn(fnStr)(scope), scope) as T;
  }

  // Reuse @atscript/ui's static resolution for the fallback path
  return resolveStatic(metadata, staticKey, opts);
}

// ── buildFieldEntry (dual-scope pattern) ─────────────────────

/**
 * `baseScope` with `field`'s evaluated `entry` — the `entry` of a
 * `@ui.form.fn.*` fn and of a `@ui.form.validate` rule; the one builder of
 * `<AsField>`, `useAsFieldScope` and the validator plugin.
 *
 * `path` is the field's path in the form data: `entry.field`, its last
 * segment `entry.name`. `entry.type` and `entry.component` are the field
 * def's; `disabled`, `hidden` and `readonly` its own state in `baseScope`
 * (`isFieldDisabled`, `isFieldHidden`, `isFieldReadonly`) unless `opts` gives
 * them; `options` are resolved in the full scope, so an options fn reads the
 * entry too.
 *
 * These are read when a fn asks for them: one of them that throws takes no fn
 * along that does not.
 */
export function buildFieldEntry(
  field: FormFieldDef,
  baseScope: TFnScope,
  path: string,
  opts?: TBuildFieldEntryOpts,
): TFnScope {
  const prop = field.prop;
  const evaluated = (): TFieldEvaluated => ({
    field: path,
    type: field.type,
    component: field.component,
    name: path.slice(path.lastIndexOf(".") + 1),
    optional: prop.optional ?? false,
    get disabled() {
      return opts?.disabled ?? isFieldDisabled(prop, baseScope);
    },
    get hidden() {
      return opts?.hidden ?? isFieldHidden(prop, baseScope);
    },
    get readonly() {
      return opts?.readonly ?? isFieldReadonly(field, baseScope);
    },
  });
  const entry = Object.defineProperty(evaluated(), "options", {
    enumerable: true,
    get: () => {
      // The entry an options fn gets has no options yet.
      const scope = { ...baseScope, entry: evaluated() };
      return resolveOptions(prop, scope, field.labelsFrom, baseScope.t, opts?.modelT);
    },
  });
  return { ...baseScope, entry };
}
