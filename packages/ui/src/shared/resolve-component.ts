import { DEV } from "./dev";

/** The named components a development build warned about, once each. */
const warned = new Set<string>();

/**
 * Which component renders a form field, a union variant or a table cell
 * (since 0.1.208) — the one order of forms and tables. `entry` is the field's
 * `FormFieldDef` or the column's `ColumnDef`: the component
 * `entry.component` names (`@ui.form.component` / `@ui.table.component`) in
 * `maps.components`, else `maps.types[entry.customType]` (a form's
 * `@ui.form.type` on a structured field), else `maps.types[entry.type]`;
 * `undefined` when none has one — the caller's default. A named component
 * the map lacks falls through to the type's, with a warning in development
 * (once per name).
 */
export function resolveComponent<C>(
  entry: { component?: string; customType?: string; type: string },
  maps: { components?: Record<string, C>; types?: Record<string, C> },
): C | undefined {
  const { components, types } = maps;
  const name = entry.component;
  const named = name ? components?.[name] : undefined;
  if (DEV && name && !named && !warned.has(name)) {
    warned.add(name);
    console.warn(
      `[ui] component "${name}" is not in the components map — rendering the type's component`,
    );
  }
  return named ?? (entry.customType ? types?.[entry.customType] : undefined) ?? types?.[entry.type];
}
