import type { TAtscriptAnnotatedType, TValidatorPlugin } from "@atscript/typescript/utils";

export type ValidatorOpts = NonNullable<Parameters<TAtscriptAnnotatedType["validator"]>[0]>;
type ValidatorInstance = ReturnType<TAtscriptAnnotatedType["validator"]>;

/**
 * Whether `value` is what a form sends for a field of type `def` nobody filled in: `""`, `null`, or
 * `false` for a checkbox.
 */
function isNotFilled(def: TAtscriptAnnotatedType, value: "" | null | false): boolean {
  const { type } = def;
  if (type.kind === "union") return type.items.some((item) => isNotFilled(item, value));
  if (type.kind !== "") return false;
  if (value === null) return true;
  if (value === false) return type.designType === "boolean";
  // `""` is a wrong value of a number or a boolean; a decimal and a long are texts.
  return type.designType !== "number" && type.designType !== "boolean";
}

const MIN_LENGTH = "expect.minLength";
const growing = new WeakMap<TAtscriptAnnotatedType, TAtscriptAnnotatedType>();

/** `def` of a list, without its `@expect.minLength`: rows may still be missing. */
function withoutMinLength(def: TAtscriptAnnotatedType): TAtscriptAnnotatedType {
  let copy = growing.get(def);
  if (!copy) {
    const metadata = new Map<string, unknown>(def.metadata);
    metadata.delete(MIN_LENGTH);
    copy = Object.create(def, { metadata: { value: metadata } }) as TAtscriptAnnotatedType;
    growing.set(def, copy);
  }
  return copy;
}

const passNotFilled: TValidatorPlugin = (ctx, def, value: unknown) => {
  if (value === "" || value === null || value === false) {
    return isNotFilled(def, value) ? true : undefined;
  }
  return Array.isArray(value) && def.metadata.has(MIN_LENGTH)
    ? ctx.validateAnnotatedType(withoutMinLength(def), value)
    : undefined;
};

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
