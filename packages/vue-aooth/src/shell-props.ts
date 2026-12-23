import { AsFieldShell, type TAsComponentProps } from "@atscript/vue-form";

const declared = Object.keys((AsFieldShell as unknown as { props: object }).props);

/**
 * Of a component's `$props`, those `<AsFieldShell>` declares. Vue makes an attribute of its root
 * of any other one, where the password `<AsPasswordRules>` judges would stand in the page.
 */
export function shellProps<V>(props: TAsComponentProps<V>): TAsComponentProps<V> {
  const own = props as unknown as Record<string, unknown>;
  const entries = declared.filter((name) => name in own).map((name) => [name, own[name]]);
  return Object.fromEntries(entries) as TAsComponentProps<V>;
}
