import { useCallback, useMemo } from "react";
import type { FormFieldDef } from "@atscript/ui";
import {
  createChildFields,
  createFieldData,
  createOptionalField,
  createVisibleFields,
  type UseAsDataReturn,
  type UseAsFieldScopeReturn as ChildFields,
} from "@atscript/ui-core/form";
import { plainOf, type ComputedRef } from "@atscript/ui-core/reactivity";
import { storeOf, type AsNestedSectionsStore } from "./sections-store";
import type { AsFieldComponents, AsTypeComponents } from "../components/types";
import {
  useAsPosition,
  useFormContext,
  useFormPosition,
  useMaybeFormContext,
  useMaybeFormPosition,
  type AsUnionVariant,
} from "./context";
import { useTracked } from "./use-tracked";

/** Where the component is in the form's data, dotted: `"address"`, `"items.2"`; `""` at the root. */
export function useAsPath(): string {
  return useTracked(useAsPosition().scope.path);
}

/**
 * How deep the component is nested: the form's own object is 0, a section in it 1, a card in that
 * 2; -1 outside of them. What `level` of `<AsCollapsible>` takes.
 */
export function useAsLevel(): number {
  return useAsPosition().level;
}

/** A value of the form's data, and what sets it. */
export type UseAsValueAtReturn<T = unknown> = [
  value: T | undefined,
  setValue: (value: T | undefined) => void,
];
export type UseAsSiblingReturn<T = unknown> = UseAsValueAtReturn<T>;

/** The value at a path of the form's data, and what sets it. A set one is an edit, as one of the user. */
export function useAsValueAt<T = unknown>(path: string): UseAsValueAtReturn<T> {
  const data = useFieldData();
  const source = useMemo(() => data.getValueAt(path), [data, path]);
  const setValue = useCallback((next?: T) => data.setValueAt(path, next), [data, path]);
  return [usePlain(source) as T | undefined, setValue];
}

/** The value of a field next to the component's own (`useAsPath`), and what sets it. */
export function useAsSibling<T = unknown>(name: string): UseAsSiblingReturn<T> {
  const data = useFieldData();
  const source = useMemo(() => data.siblingValue(name), [data, name]);
  const setValue = useCallback((next?: T) => data.setSibling(name, next), [data, name]);
  return [usePlain(source) as T | undefined, setValue];
}

function usePlain(source: ComputedRef<unknown>): unknown {
  return useTracked(useCallback(() => plainOf(source.value), [source]));
}

function useFieldData(): UseAsDataReturn {
  const { form, scope } = useMaybeFormPosition();
  return useMemo(() => createFieldData(form, scope), [form, scope]);
}

export interface UseAsFieldScopeReturn extends ChildFields, Pick<UseAsDataReturn, "displayText"> {}

/**
 * For a component of your own that lays out the fields of an object: what a field inside it is
 * called, whether it is hidden, how its value reads, without rendering the field. Its functions
 * read the form as it is now; to follow it, call them in {@link useTracked}:
 *
 * ```tsx
 * const { resolveProp } = useAsFieldScope();
 * const label = useTracked(() => resolveProp<string>(field, UI_FORM_FN_LABEL, META_LABEL));
 * ```
 */
export function useAsFieldScope(): UseAsFieldScopeReturn {
  const { form, scope } = useFormPosition("useAsFieldScope");
  const { displayText } = useFieldData();
  return useMemo(
    () => ({ ...createChildFields(form, scope), displayText }),
    [form, scope, displayText],
  );
}

/** The ones of `fields` that are not hidden. */
export function useAsVisibleFields(fields: readonly FormFieldDef[] | undefined): FormFieldDef[] {
  const { form, scope } = useFormPosition("useAsVisibleFields");
  return useTracked(
    useMemo(() => {
      // Each by itself: when the function of one throws, the others still come and go.
      const each = (fields ?? []).map((field) => createVisibleFields(form, scope, [field]));
      return () => each.flatMap((one) => one.value);
    }, [form, scope, fields]),
  );
}

export interface UseAsOptionalFieldReturn {
  /**
   * Whether the field can be switched on and off: it is optional (`name?: T`), and no related row
   * (`@db.rel.to`) of a stored record (`mode: "edit"`).
   */
  optional: boolean;
  /** Whether it holds a value, or was switched on and has none yet: a number starts empty. */
  enabled: boolean;
  /** Switches it on, with its default value, or off. Does nothing where the form is locked. */
  toggle: (enabled: boolean) => void;
}

/** Switches an optional field next to the component on and off, without rendering it. */
export function useAsOptionalField(field: FormFieldDef): UseAsOptionalFieldReturn {
  const { form, scope } = useFormPosition("useAsOptionalField");
  const { optional, enabled, toggle } = useMemo(
    () => createOptionalField(form, scope, field),
    [form, scope, field],
  );
  return { optional, enabled: useTracked(enabled), toggle };
}

export interface UseAsTypeMapReturn {
  types: AsTypeComponents;
  components: AsFieldComponents | undefined;
}

/** The components of the form around the caller: its `types` and `components`. */
export function useAsTypeMap(): UseAsTypeMapReturn {
  const { types, components } = useFormContext("useAsTypeMap");
  return { types: useTracked(types), components: useTracked(components) };
}

/** How many errors there are at a path and below it, by path: for a tab or a section to show. */
export function useAsDescendantErrorCounts(): ReadonlyMap<string, number> {
  return useTracked(useFormContext("useAsDescendantErrorCounts").form.descendantErrorCounts);
}

/**
 * Hides the error the app has set at a path (`errors`, `setErrors`), as an edit of the field
 * does. Outside a form it does nothing.
 */
export function useAsErrorDismiss(): (path: string) => void {
  const { form } = useMaybeFormPosition();
  return form.dismissError ?? noop;
}
const noop = () => {};

/**
 * For the component of a union's variant: the variants to choose from and the switch between
 * them; `undefined` for any other field. `<AsFieldShell>` shows them itself.
 */
export function useAsUnionVariant(): AsUnionVariant | undefined {
  return useAsPosition().variant;
}

export interface UseAsNestedSectionsReturn extends Pick<
  AsNestedSectionsStore,
  "setOpen" | "toggle" | "expandAll" | "collapseAll"
> {
  /** The paths of the open sections. */
  open: ReadonlySet<string>;
  isOpen: (path: string) => boolean;
  /** Whether every section on the page is open. */
  allOpen: boolean;
}

/**
 * The open sections of a form, and what opens and closes them: of the form around the component,
 * or of a store the page made with {@link createAsNestedSectionsStore}.
 */
export function useAsNestedSections(store?: AsNestedSectionsStore): UseAsNestedSectionsReturn {
  const context = useMaybeFormContext();
  const sections = storeOf(store) ?? context?.form.sections;
  if (!sections) {
    throw new Error(
      "[atscript-ui] useAsNestedSections needs a store: pass one, or call it inside a form.",
    );
  }
  const view = useCallback(
    () => ({
      open: new Set(sections.open.value) as ReadonlySet<string>,
      allOpen: sections.allOpen(),
    }),
    [sections],
  );
  const { open, allOpen } = useTracked(view);
  const { setOpen, toggle, expandAll, collapseAll } = sections;
  return {
    open,
    allOpen,
    isOpen: (path) => open.has(path),
    setOpen,
    toggle,
    expandAll,
    collapseAll,
  };
}
