import {
  getFieldMeta,
  parseStaticAttrs,
  resolveAttrs,
  UI_TABLE_ATTR,
  UI_TABLE_CLASSES,
  UI_TABLE_FN_ATTR,
  UI_TABLE_FN_CLASSES,
  UI_TABLE_FN_STYLES,
  UI_TABLE_STYLES,
  type ColumnDef,
  type SortControl,
  type TableDef,
  type UiT,
} from "@atscript/ui";
import type { TAtscriptAnnotatedType } from "@atscript/typescript/utils";
import type { FieldFilters } from "@atscript/ui-table";
import type { Ref, ShallowRef, StyleValue } from "../reactivity";
import type { AskApp } from "../ask-app";
import { fixedAndComputed } from "../fixed-and-computed";
import type { CellBindings } from "./types";

/** Frozen sentinel for columns with no cell-level annotations. */
const EMPTY_BINDINGS: CellBindings = Object.freeze({}) as CellBindings;

const TABLE_FN_KEYS = { staticKey: UI_TABLE_ATTR, fnKey: UI_TABLE_FN_ATTR } as const;

interface ColumnMeta {
  prop: TAtscriptAnnotatedType;
  hasClasses: boolean;
  hasStyles: boolean;
  hasAttrs: boolean;
  /** True when any `@ui.table.fn.*` is present — only then does scope.ctx need to be built. */
  hasAnyFn: boolean;
  /**
   * Cached bindings for static-only columns. Populated on first hit and reused
   * for every cell render — avoids per-cell metadata reads and object allocation.
   */
  staticBindings?: CellBindings;
}

/**
 * Per-`TableDef.type` cache of column resolution metadata. Avoids re-probing
 * per-key annotations on every cell render. The flat type tree itself is
 * already pre-built on `TableDef.flatMap`.
 */
const metaCache = new WeakMap<TAtscriptAnnotatedType, Map<string, ColumnMeta>>();

const EMPTY_META_MAP: Map<string, ColumnMeta> = new Map();

function getColumnMetaMap(def: TableDef): Map<string, ColumnMeta> {
  // `createStaticTableState` (enum value-help dialog) synthesizes a
  // TableDef with `type: undefined`. WeakMap rejects non-object keys, so
  // skip the cache and return a frozen empty map — flatMap is empty too.
  if (def.type === null || typeof def.type !== "object") return EMPTY_META_MAP;

  let map = metaCache.get(def.type);
  if (map) return map;

  map = new Map();
  for (const [path, prop] of def.flatMap.entries()) {
    if (path === "") continue;
    const m = prop.metadata;
    const hasFnClasses = m.has(UI_TABLE_FN_CLASSES as keyof AtscriptMetadata);
    const hasFnStyles = m.has(UI_TABLE_FN_STYLES as keyof AtscriptMetadata);
    const hasFnAttrs = m.has(UI_TABLE_FN_ATTR as keyof AtscriptMetadata);
    const hasClasses = hasFnClasses || m.has(UI_TABLE_CLASSES as keyof AtscriptMetadata);
    const hasStyles = hasFnStyles || m.has(UI_TABLE_STYLES as keyof AtscriptMetadata);
    const hasAttrs = hasFnAttrs || m.has(UI_TABLE_ATTR as keyof AtscriptMetadata);
    if (!hasClasses && !hasStyles && !hasAttrs) continue;
    map.set(path, {
      prop,
      hasClasses,
      hasStyles,
      hasAttrs,
      hasAnyFn: hasFnClasses || hasFnStyles || hasFnAttrs,
    });
  }
  metaCache.set(def.type, map);
  return map;
}

/**
 * Whether any column of `def` has cell bindings — a renderer skips the
 * per-cell `state.cellBindings(...)` call (and its `v-bind`) without one.
 */
export function hasCellBindings(def: TableDef | null | undefined): boolean {
  return !!def && getColumnMetaMap(def).size > 0;
}

/**
 * `state.cellBindings(row, column, index)`: a column with no
 * `@ui.table.classes` / `styles` / `attr` (static or `fn`) short-circuits to a
 * frozen empty object — no scope built, no reactive reads, no allocation; a
 * static-only column reuses one cached object. Off-screen rows pay nothing:
 * a virtualised renderer asks for visible cells only.
 */
export function createCellBindings(scope: {
  tableDef: ShallowRef<TableDef | null>;
  searchTerm: Ref<string>;
  filters: ShallowRef<FieldFilters>;
  sorters: ShallowRef<SortControl[]>;
  t: UiT;
  ask: AskApp;
}): (row: Record<string, unknown>, column: ColumnDef, index: number) => CellBindings {
  return (row, column, rowIndex) => {
    const def = scope.tableDef.value;
    if (!def) return EMPTY_BINDINGS;
    const colMeta = getColumnMetaMap(def).get(column.path);
    if (!colMeta) return EMPTY_BINDINGS;

    if (!colMeta.hasAnyFn) {
      return (colMeta.staticBindings ??= buildStaticBindings(colMeta));
    }

    const fnScope = {
      t: scope.t,
      row,
      ctx: {
        searchTerm: scope.searchTerm.value,
        filters: scope.filters.value,
        sorters: scope.sorters.value,
        rowIndex,
      },
    };
    const { prop } = colMeta;
    const ask = <T>(key: string, resolve: () => T, otherwise?: T) =>
      scope.ask<T | undefined>(`@${key} of ${column.path}`, resolve, otherwise);
    // A function that throws leaves what is fixed.
    const both = <T>(fnKey: string, staticKey: string) =>
      ask(
        fnKey,
        () => fixedAndComputed<T>(prop, fnKey, staticKey, fnScope),
        getFieldMeta(prop, staticKey) as T | undefined,
      );
    const cls = colMeta.hasClasses
      ? both<CellBindings["class"]>(UI_TABLE_FN_CLASSES, UI_TABLE_CLASSES)
      : undefined;
    const style = colMeta.hasStyles
      ? both<StyleValue>(UI_TABLE_FN_STYLES, UI_TABLE_STYLES)
      : undefined;
    const attrs = colMeta.hasAttrs
      ? ask(UI_TABLE_FN_ATTR, () => resolveAttrs(prop, fnScope, TABLE_FN_KEYS))
      : undefined;
    return toBindings(cls, style, attrs);
  };
}

function buildStaticBindings({ prop }: ColumnMeta): CellBindings {
  // `@ui.table.classes` / `@ui.table.styles` are multiple string annotations:
  // their metadata is the array of the values.
  return toBindings(
    getFieldMeta(prop, UI_TABLE_CLASSES) as string[] | undefined,
    getFieldMeta(prop, UI_TABLE_STYLES) as string[] | undefined,
    parseStaticAttrs(getFieldMeta(prop, UI_TABLE_ATTR)),
  );
}

/** One flat `v-bind` object — the shared empty one when nothing is set. */
function toBindings(
  cls: CellBindings["class"] | undefined,
  style: StyleValue | undefined,
  attrs: Record<string, unknown> | undefined,
): CellBindings {
  if (!attrs && cls === undefined && style === undefined) return EMPTY_BINDINGS;
  const out: CellBindings = attrs ? { ...attrs } : {};
  if (cls !== undefined) out.class = cls;
  if (style !== undefined) out.style = style;
  return out;
}
