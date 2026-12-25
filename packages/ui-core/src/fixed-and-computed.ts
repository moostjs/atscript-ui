import { asArray, getFieldMeta, resolveFieldProp } from "@atscript/ui";
import type { TAtscriptAnnotatedType } from "@atscript/typescript/utils";

/**
 * Classes or styles of `prop`: what its annotation `staticKey` has and what the function of `fnKey`
 * gives for `scope`, as a list when it is both. The function comes last, so it wins.
 */
export function fixedAndComputed<T>(
  prop: TAtscriptAnnotatedType,
  fnKey: string,
  staticKey: string,
  scope: object,
): T | undefined {
  const fixed = getFieldMeta(prop, staticKey);
  const computed = resolveFieldProp(prop, fnKey, undefined, scope);
  if (fixed === undefined || computed === undefined) return (computed ?? fixed) as T | undefined;
  return [...asArray(fixed), computed] as T;
}
