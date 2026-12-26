import { isNavRelation } from "@atscript/db/validator";
import {
  flattenAnnotatedType,
  type TAtscriptAnnotatedType,
  type TAtscriptTypeArray,
  type TAtscriptTypeObject,
} from "@atscript/typescript/utils";
import { soleValueMember } from "../form/db-column";
import { joinPath } from "../form/path-utils";
import { isServedType } from "../i18n/model-texts";
import { getUiTexts, type UiT } from "../i18n/ui-texts";
import { extractFieldLiteralOptions } from "../value-help/extract-literals";
import { buildColumn } from "./create-table-def";
import type { ColumnDef } from "./types";

/** The field at a path of a type, as a column of the object it is in. */
export interface FieldColumn {
  /** The column; its paths start at `holder`. */
  column: ColumnDef;
  /** The path of the object the column reads: `""` the row itself, `"lines.0"` an item of its list. */
  holder: string;
  /** Set when the path names one item of the column's list (`"tags.0"`). */
  item?: number;
}

interface Found extends FieldColumn {
  /** The field the column is made of. */
  prop: TAtscriptAnnotatedType;
}

/** What of a type is read once: its fields, and the columns asked for so far. */
interface TypeFields {
  fields: Map<string, TAtscriptAnnotatedType>;
  columns: Map<string, ColumnDef>;
}

const typeFields = new WeakMap<TAtscriptAnnotatedType, TypeFields>();

function fieldsOf(type: TAtscriptAnnotatedType): TypeFields {
  let known = typeFields.get(type);
  if (!known) {
    // Related rows are looked up when a path leads into them: a model reaches every other one.
    const fields = flattenAnnotatedType(type as TAtscriptAnnotatedType<TAtscriptTypeObject>, {
      stopAt: (_path, prop) => isNavRelation(prop),
    });
    known = { fields, columns: new Map() };
    typeFields.set(type, known);
  }
  return known;
}

const INDEX_RE = /^\d+$/;

/** {@link fieldColumn}, its options in the language of whoever asked first. */
function findColumn(type: TAtscriptAnnotatedType, path: string): Found | undefined {
  const { fields, columns } = fieldsOf(type);
  const found = (at: string, prop: TAtscriptAnnotatedType): Found => {
    let column = columns.get(at);
    if (!column) columns.set(at, (column = buildColumn(at, prop, {})));
    return { column, prop, holder: "" };
  };
  // The deepest field on the way that is listed.
  let parent = "";
  for (let dot = path.indexOf("."); dot !== -1; dot = path.indexOf(".", dot + 1)) {
    const at = path.slice(0, dot);
    const prop = fields.get(at);
    if (!prop) continue;
    parent = at;
    const list = (soleValueMember(prop) ?? prop).type;
    if (list.kind !== "array") continue;
    // Into a list, by the index of an item.
    const [index = "", ...rest] = path.slice(dot + 1).split(".");
    if (!INDEX_RE.test(index)) return undefined;
    if (rest.length === 0) return { ...found(at, prop), item: Number(index) };
    return within((list as TAtscriptTypeArray).of, `${at}.${index}`, rest.join("."));
  }
  const own = path ? fields.get(path) : undefined;
  if (own) return found(path, own);
  // Below related rows, or where a type comes again within itself.
  const prop = parent ? fields.get(parent) : undefined;
  return prop && within(soleValueMember(prop) ?? prop, parent, path.slice(parent.length + 1));
}

function within(type: TAtscriptAnnotatedType, holder: string, path: string): Found | undefined {
  const found = findColumn(type, path);
  return found && { ...found, holder: joinPath(holder, found.holder) };
}

/**
 * The field at `path` of `type` as a table's column, without a `/meta`: also of a field that no
 * table shows. `undefined` when the type has no such field. Paths lead into objects, related rows
 * and, by an index, into lists (`"lines.0.amount"`).
 *
 * `t` words the options: the labels of the type, unless the server translated it, and `Yes` /
 * `No`; the active UI texts when omitted. Kept for each type and path is what no language
 * changes, so one process can serve several.
 *
 * @internal Shared with `@atscript/ui-table`.
 */
export function fieldColumn(
  type: TAtscriptAnnotatedType,
  path: string,
  t: UiT = getUiTexts().t,
): FieldColumn | undefined {
  const found = findColumn(type, path);
  if (!found?.column.options) return found;
  const options = extractFieldLiteralOptions(found.prop, t, isServedType(type) ? undefined : t);
  return { ...found, column: { ...found.column, options } };
}
