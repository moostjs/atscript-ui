import type { TAtscriptAnnotatedType, TValidatorPlugin } from "@atscript/typescript/utils";
import {
  UI_FORM_VALIDATE,
  UI_FORM_VALIDATE_ERROR_CODE,
  asArray,
  createFormDef,
  getFieldMeta,
  getUiTexts,
  isContainerKind,
  joinPath,
  type FormFieldDef,
  type UiT,
} from "@atscript/ui";
import { buildFieldEntry } from "./dynamic-resolver";
import { compileValidatorFn } from "./fn-compiler";

/** Per-call context passed via `validator.validate(value, safe, context)`. */
export interface TValidatorContext {
  data: Record<string, unknown>;
  context: Record<string, unknown>;
  /** The rules' `t` and the language of their messages; the active UI texts when omitted. */
  t?: UiT;
  /**
   * Where the validated value sits in the form data — a field validated on its
   * own (`createFieldValidator`) is walked from `""`: its path, so a rule's
   * `entry.field` is the one a submit gives. `""` when omitted. Since 0.1.208.
   */
  path?: string;
}

/** Per node: the field a form of its type renders — the `type` and `component` of its `entry`. */
const fieldOfNode = new WeakMap<TAtscriptAnnotatedType, FormFieldDef>();

function fieldOf(node: TAtscriptAnnotatedType): FormFieldDef {
  let field = fieldOfNode.get(node);
  if (!field) fieldOfNode.set(node, (field = createFormDef(node).rootField));
  return field;
}

/**
 * Whether `value` does NOT have the shape of container `kind` (an object, or
 * an array for array / tuple). A container rule only sees a value of its
 * container's shape; anything else (a missing object, a non-array) falls
 * through to the validator's own shape error instead of handing the rule a
 * value it would crash on.
 */
function containerShapeMismatch(kind: string, value: unknown): boolean {
  if (kind === "object") return typeof value !== "object" || value === null || Array.isArray(value);
  return !Array.isArray(value);
}

/**
 * Creates an ATScript validator plugin that processes `@ui.form.validate` annotations
 * using compiled function strings.
 *
 * The rule receives `(value, data, context, entry)`: `value` is the node's own
 * value (the whole object for an interface / object-type rule), `data` is the
 * form data passed in the validation context, `entry` the node's field
 * ({@link buildFieldEntry}): the field a form of its type renders, at its path
 * in the form data.
 *
 * On a leaf, a failing rule ends that leaf's validation (`@expect.*` is not
 * checked). On an object / array / tuple, a failing rule is recorded at the
 * container's path and its children are still validated, so a container-level
 * rule never hides field-level errors.
 *
 * Usage:
 *   const plugin = uiFnsValidatorPlugin()
 *   const validator = new Validator(field.prop, { plugins: [plugin] })
 *   validator.validate(value, true, { data: formData, context })
 */
export function uiFnsValidatorPlugin(): TValidatorPlugin {
  return (ctx, def, value) => {
    const hasValidators = getFieldMeta(def, UI_FORM_VALIDATE);
    if (!hasValidators) return undefined;
    // Object / array / tuple rules are container-level: a failing rule reports
    // at the container's own path and the walk still descends into children.
    // The shape guard exists because atscript validator plugins are pre-hooks
    // that run BEFORE the node's own type / shape check; a post-check hook
    // upstream would make it unnecessary.
    const container = isContainerKind(def.type.kind);
    if (container && containerShapeMismatch(def.type.kind, value)) return undefined;

    const fnsCtx = ctx.context as TValidatorContext | undefined;
    const data = fnsCtx?.data ?? {};
    const context = fnsCtx?.context ?? {};

    // The rules' scope with the node's `entry` (`t` resolved once for every rule)
    const t = fnsCtx?.t ?? getUiTexts().t;
    const baseScope = { v: value, data, context, entry: undefined, t };
    const scope = buildFieldEntry(fieldOf(def), baseScope, joinPath(fnsCtx?.path ?? "", ctx.path));

    // Run custom validators with full scope
    const fns = asArray(hasValidators);
    for (const fnStr of fns) {
      if (typeof fnStr !== "string") {
        continue;
      }

      const fn = compileValidatorFn(fnStr);
      const result = fn(scope);

      if (result !== true) {
        // Worded with `t` here: the code marks it final, so the form's lookup leaves it alone.
        ctx.error(
          t(typeof result === "string" ? result : "UI_VALIDATION_FAILED"),
          undefined,
          undefined,
          { code: UI_FORM_VALIDATE_ERROR_CODE },
        );
        // Still walk a container's children so their own errors are reported.
        if (container) ctx.validateAnnotatedType(def, value);
        return false;
      }
    }

    return undefined; // fall through to @expect.* validation
  };
}
