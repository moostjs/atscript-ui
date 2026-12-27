import { fieldColumn, getUiTexts, isServedType, UI_DICT_ATTR, type TableDef } from "@atscript/ui";
import type { CellTextOptions } from "./cell-text";
import { formatFieldValue } from "./field-value";

/** One field of a record, as a name and a text: a line of a list of facts. */
export interface Fact {
  path: string;
  label: string;
  /** `""` for an empty value; `undefined` while the record is not there. */
  text: string | undefined;
  /** A number, or an amount: `<AsFacts>` writes it as the cells of a table (`as-digits`). */
  isNumber?: true;
}

/**
 * The fields at `paths` of one record as names and texts, written as a table of `type` writes them
 * ({@link formatFieldValue}). A path the type does not have is left out. Without a `row` the names
 * come alone, to show while it loads.
 */
export function recordFacts(
  type: TableDef["type"],
  paths: readonly string[],
  row: object | null | undefined,
  options: CellTextOptions = {},
): Fact[] {
  const { t = getUiTexts().t } = options;
  const facts: Fact[] = [];
  for (const path of paths) {
    const field = fieldColumn(type, path, t);
    if (!field) continue;
    const { label } = field.column;
    facts.push({
      path,
      // The server translated the names it served.
      label: isServedType(type) ? label : t(label),
      text: row ? formatFieldValue(type, path, row, options) : undefined,
      ...(field.column.type === "number" && { isNumber: true as const }),
    });
  }
  return facts;
}

/** The fields that the model marks as facts about a record: `@ui.dict.attr`. */
export function markedFacts(type: TableDef["type"]): string[] {
  const { props } = type.type as { props?: ReadonlyMap<string, TableDef["type"]> };
  return [...(props ?? [])].flatMap(([path, prop]) =>
    prop.metadata.has(UI_DICT_ATTR) ? [path] : [],
  );
}

/**
 * The fields to read for {@link recordFacts}: `paths`, and what their texts take from other fields
 * (a currency, a unit, the text of a code). A path the type does not have is left out.
 */
export function factFields(type: TableDef["type"], paths: readonly string[]): string[] {
  const fields = new Set<string>();
  for (const path of paths) {
    const field = fieldColumn(type, path);
    if (!field) continue;
    fields.add(path);
    const { holder, column } = field;
    for (const sibling of column.selectWith ?? []) {
      fields.add(holder ? `${holder}.${sibling}` : sibling);
    }
  }
  return [...fields];
}
