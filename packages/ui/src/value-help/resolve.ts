import type {
  TAtscriptAnnotatedType,
  TAtscriptTypeFinal,
  TAtscriptTypeObject,
} from "@atscript/typescript/utils";
import { getMetaEntry, resetMetaCache, type MetaCacheEntry } from "../shared/meta-cache";
import { META_ID, UI_DICT_ATTR, UI_DICT_DESCR, UI_DICT_LABEL } from "../shared/annotation-keys";
import type { ValueLabel, ValueLabelArrangement } from "../shared/value-label";
import { isReadable } from "../table/create-table-def";
import type { MetaResponse } from "../table/types";
import type { ValueHelpSourceOptions } from "./source";
import type { ValueHelpInfo } from "./types";

/**
 * Field-role + capability metadata for a value-help target, lazily resolved
 * from the target's own `/meta` endpoint.
 */
export interface ResolvedValueHelp {
  url: string;
  primaryKeys: string[];
  /**
   * The declared label of the codes bound to this dictionary: the binding's
   * `@ui.valueHelp.label` (when resolved with its `info`), else the
   * dictionary's `@ui.dict.label` — with its arrangement. A binding's label
   * the caller cannot read (not in the served type, not listed in `/meta`
   * `fields`, or write-only) counts as absent: the dictionary's applies.
   * `undefined` when neither is declared and readable. Codes show its text
   * only when it is set (`valueHelpText`). Since 0.1.207.
   */
  label?: ValueLabel;
  /**
   * The field a picker shows as each row's text: `label.field`, else the
   * first string field that is not a key, else the key.
   */
  labelField: string;
  descrField: string | undefined;
  attrFields: string[];
  filterableFields: string[];
  sortableFields: string[];
  searchable: boolean;
  targetType: TAtscriptAnnotatedType;
}

/** Per meta-cache entry: the dictionary resolved for each binding's label. */
const byBinding = new WeakMap<MetaCacheEntry, Map<string, Promise<ResolvedValueHelp>>>();

/**
 * Lazily fetch and extract value-help metadata for the given URL.
 *
 * - Issues exactly one `GET {url}/meta` per URL and UI locale across the
 *   session (shared via meta-cache).
 * - Concurrent callers with the same URL share the in-flight promise.
 * - If the underlying fetch rejects, the cache entry is evicted so a later
 *   retry performs a fresh fetch.
 *
 * `options.texts` — the app's UI texts (see `getMetaEntry`); the active ones
 * by default. `options.clientFactory` — the factory the host (a form's or a
 * table's `clientFactory`) builds its clients with: it seeds the client when
 * this call creates the entry for the URL and locale (default: the app-wide
 * one). Since 0.1.168. `options.info` — the binding resolved for: its
 * `@ui.valueHelp.label` becomes the `label` and the `labelField`, resolved
 * once per entry and label (since 0.1.207).
 */
export function resolveValueHelp(
  url: string,
  options?: ValueHelpSourceOptions & { info?: Pick<ValueHelpInfo, "label"> },
): Promise<ResolvedValueHelp> {
  const entry = getMetaEntry(url, options?.clientFactory, { texts: options?.texts });
  entry.resolved ??= Promise.all([entry.meta, entry.type]).then(([meta, type]) =>
    buildResolved(url, meta, type),
  );
  const own = options?.info?.label;
  if (!own) return entry.resolved;
  let bindings = byBinding.get(entry);
  if (!bindings) byBinding.set(entry, (bindings = new Map()));
  const id = `${own.field}\0${own.arrangement ?? ""}`;
  let resolved = bindings.get(id);
  if (!resolved) {
    resolved = Promise.all([entry.meta, entry.resolved]).then(([meta, base]) => {
      const props = (base.targetType.type as Partial<TAtscriptTypeObject>).props;
      if (!props?.has(own.field)) return base;
      const label = readableLabel(meta, own.field, own.arrangement ?? base.label?.arrangement);
      return label ? { ...base, label, labelField: label.field } : base;
    });
    bindings.set(id, resolved);
  }
  return resolved;
}

/** `field` of the served type as a label, when the caller may read it (`isReadable`). */
function readableLabel(
  meta: MetaResponse,
  field: string,
  arrangement: ValueLabelArrangement | undefined,
): ValueLabel | undefined {
  if (!isReadable(meta.fields?.[field])) return undefined;
  return { field, arrangement: arrangement ?? "textKey" };
}

/** Thin alias over `resetMetaCache` — retained so existing test code keeps working. */
export function resetValueHelpCache(): void {
  resetMetaCache();
}

function buildResolved(
  url: string,
  meta: MetaResponse,
  targetType: TAtscriptAnnotatedType,
): ResolvedValueHelp {
  const objectType =
    targetType.type.kind === "object" ? (targetType.type as TAtscriptTypeObject) : undefined;
  const versionColumn = meta.versionColumn;

  const primaryKeys: string[] = [];
  let label: ValueLabel | undefined;
  let descrField: string | undefined;
  const attrFields: string[] = [];
  let firstStringField: string | undefined;

  if (objectType) {
    for (const [name, fieldProp] of objectType.props) {
      if (name === versionColumn) continue;
      const isPK = fieldProp.metadata.has(META_ID);
      if (isPK) primaryKeys.push(name);

      const dictLabel = fieldProp.metadata.get(UI_DICT_LABEL);
      if (dictLabel !== undefined) {
        // `@ui.dict.label` → `true`; `@ui.dict.label 'keyText'` → the arrangement
        const arrangement = typeof dictLabel === "string" ? dictLabel : undefined;
        label = readableLabel(meta, name, arrangement as ValueLabelArrangement | undefined);
      }
      if (fieldProp.metadata.has(UI_DICT_DESCR)) descrField = name;
      if (fieldProp.metadata.has(UI_DICT_ATTR)) attrFields.push(name);

      if (
        !firstStringField &&
        !isPK &&
        fieldProp.type.kind === "" &&
        (fieldProp.type as TAtscriptTypeFinal).designType === "string"
      ) {
        firstStringField = name;
      }
    }
  }

  const labelField = label?.field ?? firstStringField ?? primaryKeys[0] ?? "id";

  const filterableFields: string[] = [];
  const sortableFields: string[] = [];
  if (meta.fields) {
    for (const [name, fm] of Object.entries(meta.fields)) {
      if (name === versionColumn) continue;
      if (fm?.filterable) filterableFields.push(name);
      if (fm?.sortable) sortableFields.push(name);
    }
  }

  return {
    url,
    primaryKeys,
    ...(label && { label }),
    labelField,
    descrField,
    attrFields,
    filterableFields,
    sortableFields,
    searchable: !!meta.searchable,
    targetType,
  };
}
