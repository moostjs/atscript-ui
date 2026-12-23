import { useMemo, type ReactNode } from "react";
import { joinPath } from "@atscript/ui";
import { computed } from "@atscript/ui-core/reactivity";
import {
  fromOpaque,
  PositionContext,
  useAsPosition,
  type AsFieldPosition,
  type FieldPosition,
} from "../hooks/context";

export interface AsFieldScopeProps {
  /** `position` of `useAsField`, for the field whose fields are inside. Default: the one around. */
  position?: AsFieldPosition | undefined;
  /** Where the fields inside are below it, when their own paths do not say it. */
  pathPrefix?: string | undefined;
  /**
   * How many nesting levels the markup around the fields stands for, when it replaces the section
   * of an object (a tab, a pane): the sections inside then look as they do inside a section.
   */
  levels?: number | undefined;
  children?: ReactNode;
}

/**
 * Puts what is inside it below a field: the paths of the fields there start with the path of
 * that one. `<AsField>` renders it around its component; you need it around the fields of an
 * object, an array, a tuple or a union rendered with `useAsField` alone.
 */
export function AsFieldScope({ position, pathPrefix, levels = 0, children }: AsFieldScopeProps) {
  const around = useAsPosition();
  const from = fromOpaque(position) ?? around;
  const inside = useMemo((): FieldPosition => {
    if (pathPrefix === undefined && levels === 0) return from;
    const { scope, level } = from;
    const path = computed(() => joinPath(scope.path.value, pathPrefix ?? ""));
    return { scope: { ...scope, path }, level: level + levels };
  }, [from, pathPrefix, levels]);
  return <PositionContext value={inside}>{children}</PositionContext>;
}
