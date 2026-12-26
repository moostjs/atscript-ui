import { createAskApp } from "../ask-app";
import { resolveRowStatus, rowStatusAttrs, type RowStatusHook } from "./status";
import type { ReactiveTableState, RowAttrsHook, RowClassHook, RowSelectableVerdict } from "./types";

type Row = Record<string, unknown>;

/** What the row hooks say about one row. */
export interface RowMeta {
  selectable: RowSelectableVerdict;
  /** The result of the `rowClass` hook. */
  cls: ReturnType<RowClassHook> | undefined;
  /** The result of the `rowAttrs` hook, and what marks a row with a status. */
  attrs: Record<string, unknown> | undefined;
}

/** A renderer's own row hooks; whether a row is selectable comes from the table's state. */
export interface RowHooks {
  rowClass?: RowClassHook;
  rowAttrs?: RowAttrsHook;
  rowStatus?: RowStatusHook;
}

/** The state {@link resolveRowMeta} reads; a renderer without a table has none. */
export type RowMetaState = Pick<ReactiveTableState, "rowSelectable" | "isRowSelectable" | "askApp">;

const askAlone = createAskApp();

/** The meta of every row of a table without hooks: one shared object. */
export const PLAIN_ROW_META: RowMeta = Object.freeze({
  selectable: Object.freeze({ ok: true }),
  cls: undefined,
  attrs: undefined,
});

/** Whether any row hook is there: without one, no row needs {@link resolveRowMeta}. */
export function hasRowHooks(state: RowMetaState | undefined, hooks: RowHooks): boolean {
  const { rowClass, rowAttrs, rowStatus } = hooks;
  return !!state?.rowSelectable.value || !!rowClass || !!rowAttrs || !!rowStatus;
}

/**
 * Asks the row hooks about one row; one that throws has no answer for it. `isSelected` is asked
 * only by a hook that reads `ctx.selected`: any other is not run again when the selection changes.
 */
export function resolveRowMeta(
  state: RowMetaState | undefined,
  hooks: RowHooks,
  row: Row,
  index: number,
  isSelected: () => boolean,
): RowMeta {
  const ctx = {
    index,
    get selected() {
      return isSelected();
    },
  };
  const ask = state?.askApp ?? askAlone;
  const attrs = hooks.rowAttrs && ask("rowAttrs", () => hooks.rowAttrs!(row, ctx), undefined);
  const status = hooks.rowStatus && resolveRowStatus(hooks.rowStatus, row, ask);
  return {
    selectable: state?.rowSelectable.value
      ? state.isRowSelectable(row, index)
      : PLAIN_ROW_META.selectable,
    cls: hooks.rowClass && ask("rowClass", () => hooks.rowClass!(row, ctx), undefined),
    attrs: status ? { ...attrs, ...rowStatusAttrs(status) } : attrs,
  };
}
