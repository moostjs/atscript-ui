import type { ColumnDef, FieldPathOf, UiT } from "@atscript/ui";
import { createAskApp, type AskApp } from "../ask-app";

/** What a value or a row means for the user. Each has its colour and its icon. */
export type UiStatus = "good" | "warning" | "error" | "info" | "neutral";

/** A status with the text that says why: the tooltip, and what a screen reader says. */
export interface UiStatusInfo {
  status: UiStatus;
  text?: string | undefined;
}

/** What a function of a table says of a cell or a row; nothing: it is as without the function. */
export type UiStatusAnswer = UiStatus | UiStatusInfo | null | undefined;

/**
 * The status of cells (`cellStatus` of `<AsTable>` / `<AsWindowTable>`): a function per column, by
 * path. A column without one costs nothing, and `null` switches one off:
 * `{ ...statuses, stock: null }`.
 *
 * `CellStatusMap<Order>` knows the names of the columns and the row. The keys of `displayColumns`
 * come after it: `CellStatusMap<Order, "margin">`.
 */
export type CellStatusMap<Row = any, OwnColumns extends string = never> = {
  readonly [Path in FieldPathOf<Row> | OwnColumns]?:
    | ((row: Row) => UiStatusAnswer)
    | null
    | undefined;
};

/** The status of a row (`rowStatus`), shown as a mark at its side. */
export type RowStatusHook<Row = any> = (row: Row) => UiStatusAnswer;

/** A status without a text: the same object each time, so nothing renders again for it. */
const PLAIN: Readonly<Record<string, UiStatusInfo | undefined>> = Object.freeze({
  __proto__: null,
  good: { status: "good" },
  warning: { status: "warning" },
  error: { status: "error" },
  info: { status: "info" },
  neutral: { status: "neutral" },
} as Record<UiStatus, UiStatusInfo>);

/** What a function has said, as an object; nothing for a word that is no status. */
export function infoOf(answer: UiStatusAnswer): UiStatusInfo | undefined {
  if (!answer) return undefined;
  if (typeof answer === "string") return PLAIN[answer];
  const plain = PLAIN[answer.status];
  return plain && answer.text ? { status: plain.status, text: answer.text } : plain;
}

/** `next`, or `before` when it says the same. */
export function keepStatus(
  before: UiStatusInfo | undefined,
  next: UiStatusInfo | undefined,
): UiStatusInfo | undefined {
  const same = before && next && before.status === next.status && before.text === next.text;
  return same ? before : next;
}

/** `state.cellStatus(row, column)`. `mapNow` is read at each call. */
export function createCellStatus(
  mapNow: () => CellStatusMap | undefined,
  ask: AskApp,
): (row: Record<string, unknown>, column: Pick<ColumnDef, "path">) => UiStatusInfo | undefined {
  return (row, { path }) => {
    const map = mapNow();
    // Called as a function of the map: it may be a method that reads the others.
    return map?.[path]
      ? infoOf(ask(`cellStatus of ${path}`, () => map[path]!(row), undefined))
      : undefined;
  };
}

const askAlone = createAskApp();

/** Asks `rowStatus` about one row. */
export const resolveRowStatus = (
  hook: RowStatusHook,
  row: Record<string, unknown>,
  ask: AskApp = askAlone,
): UiStatusInfo | undefined => infoOf(ask("rowStatus", () => hook(row), undefined));

/**
 * The attributes of a row's element that say its status: the styles draw the mark by them. Without
 * a text there is no `title`, so that of `rowAttrs` stays.
 */
export const rowStatusAttrs = ({ status, text }: UiStatusInfo): Record<string, string> =>
  text ? { "data-as-status": status, title: text } : { "data-as-status": status };

const WORDS = {
  good: "UI_STATUS_GOOD",
  warning: "UI_STATUS_WARNING",
  error: "UI_STATUS_ERROR",
  info: "UI_STATUS_INFO",
  neutral: "UI_STATUS_NEUTRAL",
} as const;

/** What stands for the colour of a status where nothing else does: its text, or its name. */
export const statusWords = ({ status, text }: UiStatusInfo, t: UiT): string =>
  text || t(WORDS[status]);
