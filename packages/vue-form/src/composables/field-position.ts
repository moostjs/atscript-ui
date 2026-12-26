import { joinPath } from "@atscript/ui";
import type { FieldScope, Flag } from "@atscript/ui-core/form";
import { computed, inject, markRaw, provide, unref } from "vue";
import { GONE_KEY, HIDDEN_KEY, LEVEL_KEY, LOCK_KEY, PATH_PREFIX_KEY } from "./internal-keys";
import { ROOT_LEVEL } from "./use-as-level";
import { useFieldScope } from "./use-form-context";

declare const OPAQUE: unique symbol;

/**
 * Where in a form its fields are: below a field that holds others, such as an object or a row of
 * an array. `useAsField(field)` returns the position inside a field, `<AsFieldScope>` hands it
 * down. Opaque: there is nothing in it to read.
 */
export interface AsFieldPosition {
  /** @internal */
  readonly [OPAQUE]: true;
}

/** What is in an {@link AsFieldPosition}. */
export interface FieldPosition {
  readonly scope: FieldScope;
  readonly level: number;
  /** The value of the field whose position it is. */
  readonly model: { value: unknown };
}

/** What a composable that works below a field takes. */
export interface PositionOption {
  /**
   * `position` of `useAsField(field)`, for a component that calls both. Left out: the position
   * around the component, which is the field's below its `<AsField>` or `<AsFieldScope>`.
   */
  position?: AsFieldPosition | undefined;
}

// Raw: `reactive(useAsField(field))` would unwrap the refs in it.
export const toOpaque = (position: FieldPosition) =>
  markRaw(position) as unknown as AsFieldPosition;
export const fromOpaque = (position: AsFieldPosition | undefined) =>
  position as unknown as FieldPosition | undefined;

/** The scope of `position`, else the one around the caller. */
export function useScopeAt(position: AsFieldPosition | undefined): FieldScope {
  return fromOpaque(position)?.scope ?? useFieldScope();
}

export interface AsFieldScopeProps {
  /** `position` of `useAsField`, for the field whose fields are inside. Default: the one around. */
  position?: AsFieldPosition;
  /** Where the fields inside are below it, when their own paths do not say it. */
  pathPrefix?: string;
  /**
   * How many nesting levels the markup around the fields stands for, when it replaces the section
   * of an object (a tab, a pane): the sections inside then look as they do inside a section.
   */
  levels?: number;
}

/** Hands the position of `props` down; another one is followed. */
export function provideFieldPosition(props: AsFieldScopeProps): void {
  const around = { scope: useFieldScope(), level: inject(LEVEL_KEY, ROOT_LEVEL).value };
  const from = () => fromOpaque(props.position) ?? around;
  const flag = (read: (scope: FieldScope) => Flag | undefined) =>
    computed(() => !!unref(read(from().scope)));
  provide(
    PATH_PREFIX_KEY,
    computed(() => joinPath(from().scope.path.value, props.pathPrefix ?? "")),
  );
  provide(
    LEVEL_KEY,
    computed(() => from().level + (props.levels ?? 0)),
  );
  provide(LOCK_KEY, {
    disabled: flag(({ lock }) => lock?.disabled),
    readonly: flag(({ lock }) => lock?.readonly),
  });
  provide(
    HIDDEN_KEY,
    flag(({ hidden }) => hidden),
  );
  provide(
    GONE_KEY,
    flag(({ gone }) => gone),
  );
}
