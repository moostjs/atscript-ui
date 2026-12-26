import type { FilterExpr, PageResult, Uniquery } from "@atscript/db-client";
import type { ClientFactory } from "../client-factory";
import { mergeFilters } from "../shared/merge-filters";
import { getMetaEntry, type MetaCacheEntry, type MetaEntryOptions } from "../shared/meta-cache";
import { valueHelpDictPaths } from "./dict-paths";
import { clientStore } from "./client-store";
import { readsField, resolveValueHelp, type ResolvedValueHelp } from "./resolve";
import { feedValueHelpTexts } from "./texts";
import type { ValueHelpInfo } from "./types";
import {
  sharedQuery,
  ValueHelpClient,
  type ValueHelpResult,
  type ValueHelpSearchOptions,
} from "./value-help-client";

type Row = Record<string, unknown>;

/**
 * Where a value help reads its dictionary: the app's UI texts
 * (their locale picks the `/meta` entry) and the host's client factory (a
 * form's or a table's `clientFactory`; default: the app-wide one).
 */
export type ValueHelpSourceOptions = Pick<MetaEntryOptions, "texts"> & {
  clientFactory?: ClientFactory;
};

/**
 * A binding's dictionary — the one entry point of every
 * reader: the pickers (form and table), the dropdown options and the texts of
 * codes. Rows read through it (`search`, `pages`, `record`) fill the texts of the
 * dictionary's codes (`valueHelpText`).
 */
export interface ValueHelpSource {
  /** The dictionary's meta-cache entry: hold it while mounted (`retainMetaEntry`). */
  readonly entry: MetaCacheEntry;
  /**
   * The dictionary resolved for the binding (`resolveValueHelp` with its
   * `info`), once per entry and label. Rejects when its `/meta` fails.
   */
  readonly resolve: () => Promise<ResolvedValueHelp>;
  /** A value-help search of the dictionary for the binding (`ValueHelpClient.search`). */
  readonly search: (opts?: Omit<ValueHelpSearchOptions, "info">) => Promise<ValueHelpResult>;
  /** One page of the dictionary, for a picker table (`useTable`'s `queryFn`). */
  readonly pages: (query: Uniquery, page: number, size: number) => Promise<PageResult<Row>>;
  /**
   * The one record the code `value` stands for, in the scope of the binding: its key and those of
   * `fields` that the user may read. `null` when there is none, or when the code does not name one
   * alone. Equal reads are shared like searches (`setValueHelpCacheTtl`).
   */
  readonly record: (value: unknown, fields?: readonly string[]) => Promise<Row | null>;
}

/** Per meta-cache entry: the source of each binding object. */
const sources = new WeakMap<MetaCacheEntry, WeakMap<ValueHelpInfo, ValueHelpSource>>();

/**
 * The dictionary of the binding `info`: the meta-cache entry
 * of its URL in the UI locale of `options.texts` (one `/meta` per session), a
 * client over it, and the dictionary resolved for the binding. Call it in the
 * browser only: a server render reads no dictionary.
 */
export function valueHelpSource(
  info: ValueHelpInfo,
  options?: ValueHelpSourceOptions,
): ValueHelpSource {
  const entry = getMetaEntry(info.url, options?.clientFactory, { texts: options?.texts });
  let byInfo = sources.get(entry);
  if (!byInfo) sources.set(entry, (byInfo = new WeakMap()));
  let source = byInfo.get(info);
  if (!source) {
    const client = new ValueHelpClient(entry.client);
    /** Known once resolved: a search then goes out at once. */
    let resolved: ResolvedValueHelp | undefined;
    const resolve = () =>
      resolveValueHelp(info.url, { ...options, info }).then((r) => (resolved = r));
    // The rows read fill the texts of the dictionary's codes — in the client's store when the
    // read began: rows read before a data drop (`invalidateValueHelpCache`) land in the stale one.
    source = {
      entry,
      resolve,
      search: (opts) => {
        const store = clientStore(entry.client);
        const read = (r: ResolvedValueHelp) =>
          client.search(r, { ...opts, info }).then((result) => {
            feedValueHelpTexts(store, info, r, result.items);
            return result;
          });
        return resolved ? read(resolved) : resolve().then(read);
      },
      pages: async (query, page, size) => {
        const store = clientStore(entry.client);
        const result = (await entry.client.pages(query as never, page, size)) as PageResult<Row>;
        resolve().then(
          (r) => feedValueHelpTexts(store, info, r, result.data),
          () => {},
        );
        return result;
      },
      record: async (value, fields = []) => {
        const store = clientStore(entry.client);
        const r = resolved ?? (await resolve());
        const { targetField, filter } = info;
        const rows = await sharedQuery(entry.client, {
          filter: mergeFilters(filter, { [targetField]: value } as FilterExpr),
          controls: {
            $select: [...new Set([targetField, ...fields.filter((path) => readsField(r, path))])],
            // A second row tells that the code is no key.
            $limit: 2,
          },
        });
        if (!Array.isArray(rows)) return null;
        feedValueHelpTexts(store, info, r, rows);
        return rows.length === 1 ? rows[0] : null;
      },
    };
    byInfo.set(info, source);
  }
  return source;
}

/**
 * The fields a picker table lists, of the `available` ones, in their order
 * — the one rule of the table's filter dropdown, its dialog and
 * the form's picker dialog: the binding's `@ui.valueHelp.column` fields, in
 * the order it names them; else the dictionary view (`valueHelpDictPaths`)
 * minus the fields the binding's scope pins with `=` (constant in the picker).
 */
export function valueHelpColumns<T extends { path: string }>(
  resolved: ResolvedValueHelp,
  info: Pick<ValueHelpInfo, "columns" | "pinned">,
  available: readonly T[],
): T[] {
  if (info.columns) {
    const byPath = new Map(available.map((c) => [c.path, c]));
    return info.columns.flatMap((path) => byPath.get(path) ?? []);
  }
  const paths = valueHelpDictPaths(resolved);
  const pinned = new Set(info.pinned);
  return available.filter((c) => paths.has(c.path) && !pinned.has(c.path));
}
