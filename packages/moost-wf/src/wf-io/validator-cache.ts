import type { TAtscriptAnnotatedType, TValidatorPlugin } from "@atscript/typescript/utils";

export type ValidatorOpts = NonNullable<Parameters<TAtscriptAnnotatedType["validator"]>[0]>;
type ValidatorInstance = ReturnType<TAtscriptAnnotatedType["validator"]>;

/** Whether `value` is what a form sends for a field of type `def` nobody filled in: `""` or `null`. */
function isNotFilled(def: TAtscriptAnnotatedType, value: "" | null): boolean {
  const { type } = def;
  if (type.kind === "union") return type.items.some((item) => isNotFilled(item, value));
  if (type.kind !== "") return false;
  // `""` is a wrong value of a number or a boolean; a decimal and a long are texts.
  return value === null || (type.designType !== "number" && type.designType !== "boolean");
}

const passNotFilled: TValidatorPlugin = (_ctx, def, value: unknown) =>
  (value === "" || value === null) && isNotFilled(def, value) ? true : undefined;

/** The check of a submit. */
export const SUBMIT_OPTS: ValidatorOpts = { unknownProps: "strip" };

/** The check of a half-filled form: only what is filled in has to be right. */
export const DRAFT_OPTS: ValidatorOpts = {
  partial: "deep",
  unknownProps: "strip",
  plugins: [passNotFilled],
};

const cache = new WeakMap<TAtscriptAnnotatedType, Map<ValidatorOpts, ValidatorInstance>>();

/** Memoize `type.validator(opts)` by `type` and `opts` (both by identity). */
export function getCachedValidator(
  type: TAtscriptAnnotatedType,
  opts: ValidatorOpts,
): ValidatorInstance {
  let perType = cache.get(type);
  if (!perType) {
    perType = new Map();
    cache.set(type, perType);
  }
  let validator = perType.get(opts);
  if (!validator) {
    validator = type.validator(opts);
    perType.set(opts, validator);
  }
  return validator;
}
