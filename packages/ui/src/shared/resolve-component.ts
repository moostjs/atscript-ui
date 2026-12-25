import { DEV } from "./dev";

/** The named components a development build warned about, once each. */
const warned = new Set<string>();

interface Resolvable {
  component?: string;
  customType?: string;
  type: string;
}
interface ComponentMaps<C> {
  components?: Record<string, C>;
  types?: Record<string, C>;
}

/**
 * Which component renders a form field, a union variant or a table cell
 * — the one order of forms and tables. `entry` is the field's
 * `FormFieldDef` or the column's `ColumnDef`: the component
 * `entry.component` names (`@ui.form.component` / `@ui.table.component`) in
 * `maps.components`, else `maps.types[entry.customType]` (a form's
 * `@ui.form.type` on a structured field), else `maps.types[entry.type]`;
 * `undefined` when none has one — the caller's default. A named component
 * the map lacks falls through to the type's, with a warning in development
 * (once per name).
 */
export function resolveComponent<C>(entry: Resolvable, maps: ComponentMaps<C>): C | undefined {
  const name = entry.component;
  if (DEV && name && !maps.components?.[name] && !warned.has(name)) {
    warned.add(name);
    console.warn(
      `[atscript-ui] component "${name}" is not in the components map — rendering the type's component`,
    );
  }
  return findComponent(entry, maps);
}

/** {@link resolveComponent} without the warning, for a caller that may not render the component. */
export function findComponent<C>(
  { component, customType, type }: Resolvable,
  { components, types }: ComponentMaps<C>,
): C | undefined {
  return (
    (component ? components?.[component] : undefined) ??
    (customType ? types?.[customType] : undefined) ??
    types?.[type]
  );
}
