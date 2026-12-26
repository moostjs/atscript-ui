import type {
  TAtscriptAnnotatedType,
  TAtscriptTypeFinal,
  TAtscriptTypeObject,
} from "@atscript/typescript/utils";
import { getMetaEntry, resetMetaCache, type MetaCacheEntry } from "../shared/meta-cache";
import { META_ID, UI_DICT_ATTR, UI_DICT_DESCR } from "../shared/annotation-keys";
import type { ValueLabel } from "../shared/value-label";
import { dictLabelOf, isReadable, readableLabel } from "../table/create-table-def";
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
   * only when it is set (`valueHelpText`).
   */
  label?: ValueLabel;
  /**
   * The field a picker shows as each row's text: `label.field`, else the
   * first string field the caller can read that is not a key, else the key.
   */
  labelField: string;
  /** The `@ui.dict.descr` field, when the caller can read it. */
  descrField: string | undefined;
  /** The `@ui.dict.attr` fields the caller can read. */
  attrFields: string[];
  /**
   * The fields `/meta` lets a value filter name; a text search names no other.
   * Empty when `/meta` marks no field `filterable` — a value-help controller
   * without `@ui.dict.filterable`, a mere hint there: the search then names
   * every field it reads.
   */
  filterableFields: string[];
  /**
   * The operators a field takes, where `/meta` lists them
   * (`filterOps`); a field without an entry takes all of its type.
   */
  filterOps?: Record<string, string[]>;
  sortableFields: string[];
  /** The fields `/meta` lists as readable; `undefined` when it has no `fields`. */
  readableFields?: string[];
  searchable: boolean;
  targetType: TAtscriptAnnotatedType;
}

/**
 * Whether the caller may read `path` of the dictionary, as far as its `/meta` says. The parent of
 * listed fields counts, and what is inside a listed one.
 *
 * @internal Shared with `@atscript/ui-core`.
 */
export function readsField({ readableFields }: ResolvedValueHelp, path: string): boolean {
  return (
    readableFields?.some(
      (listed) => listed === path || listed.startsWith(`${path}.`) || path.startsWith(`${listed}.`),
    ) ?? true
  );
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
 * one). `options.info` — the binding resolved for: its
 * `@ui.valueHelp.label` becomes the `label` and the `labelField`, resolved
 * once per entry and label.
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
  // A custom controller may serve no `fields`: nothing is then known unreadable.
  const listed = Object.entries(meta.fields ?? {});

  const primaryKeys: string[] = [];
  const label = dictLabelOf(meta, targetType);
  let descrField: string | undefined;
  const attrFields: string[] = [];
  let firstStringField: string | undefined;

  if (objectType) {
    for (const [name, fieldProp] of objectType.props) {
      if (name === versionColumn) continue;
      const isPK = fieldProp.metadata.has(META_ID);
      if (isPK) primaryKeys.push(name);
      // The server refuses a read or a filter that names it.
      if (listed.length > 0 && !isReadable(meta.fields[name])) continue;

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
  let filterOps: Record<string, string[]> | undefined;
  const marked = listed.some(([, fm]) => fm?.filterable);
  for (const [name, fm] of listed) {
    if (name === versionColumn) continue;
    // An entry that leaves the mark out does not refuse the filter.
    if (marked && (fm?.filterable ?? true)) filterableFields.push(name);
    if (fm?.filterOps) (filterOps ??= {})[name] = fm.filterOps;
    if (fm?.sortable) sortableFields.push(name);
  }

  return {
    url,
    primaryKeys,
    ...(label && { label }),
    labelField,
    descrField,
    attrFields,
    filterableFields,
    ...(filterOps && { filterOps }),
    sortableFields,
    ...(listed.length > 0 && {
      readableFields: listed.flatMap(([name, field]) => (isReadable(field) ? [name] : [])),
    }),
    searchable: !!meta.searchable,
    targetType,
  };
}
