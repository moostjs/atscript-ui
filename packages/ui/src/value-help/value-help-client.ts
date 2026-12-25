import type { ClientLike, FilterExpr } from "@atscript/db-client";
import type { TAtscriptAnnotatedType, TAtscriptTypeFinal } from "@atscript/typescript/utils";
import { soleValueMember } from "../form/db-column";
import { mergeFilters } from "../shared/merge-filters";
import { escapeRegex, quoted } from "../shared/str";
import { utcDay } from "../shared/to-date";
import { inferValueKind } from "../table/create-table-def";
import type { ColumnValueKind } from "../table/types";
import { coerceNumericText } from "../table/value-kind";
import { DEV } from "../shared/dev";
import { readsField, type ResolvedValueHelp } from "./resolve";
import { clientStore, now } from "./client-store";
import { valueHelpDictPaths } from "./dict-paths";
import { staleValueHelpTexts } from "./texts";
import type { ValueHelpInfo } from "./types";

export interface ValueHelpSearchOptions {
  /** Search term. Empty or undefined returns all records. */
  text?: string;
  /** "form" = PK + label + descr; "filter" = all dict fields including attrs. Default: "form". */
  mode?: "form" | "filter";
  /** Max results. Default: 20. */
  limit?: number;
  /**
   * Fields added to the ones a value-help search always reads
   * ({@link valueHelpSelect}).
   */
  select?: string[];
  /**
   * Dictionary scope — AND'd with the search filter and with `$search`: the
   * binding's `ValueHelpInfo.filter`, or in a form `valueHelpScope(info, …).filter`
   * (the filter with the host values).
   */
  filter?: FilterExpr;
  /**
   * The target field the picker commits (`ValueHelpInfo.targetField`). It is
   * selected, and it is the key of a non-searchable search — a
   * composite-key dictionary's `primaryKeys[0]` is not the value. Default:
   * `primaryKeys[0]`, or `info.targetField`.
   */
  valueField?: string;
  /**
   * The binding searched: its `targetField`, `columns` and the target fields
   * of its `fill` are always selected ({@link valueHelpSelect}).
   */
  info?: Pick<ValueHelpInfo, "targetField" | "columns" | "fill">;
}

export interface ValueHelpResult {
  items: Record<string, unknown>[];
}

// ── Search result sharing ─────────────────────────────────────
//
// A form with N pickers on one dictionary mounts N `ValueHelpClient`s that
// all fire the same initial search. Searches are shared per `Client`
// instance (its `clientStore`, next to the texts of its codes): an identical
// request (same filter + controls) joins the one in flight, and a settled
// result is reused for a short TTL. Dropped with the client, by
// `resetMetaCache()` (login / logout) and by `invalidateValueHelpCache()` (a
// backend action or delete run through vue-table's actions calls it).

/** A search shared on one client. @internal */
export interface SharedSearch {
  promise: Promise<Record<string, unknown>[]>;
  /** `performance.now()`-style timestamp the response settled at; `undefined` while in flight. */
  settledAt?: number;
}

const DEFAULT_VALUE_HELP_CACHE_TTL = 5000;
let cacheTtl = DEFAULT_VALUE_HELP_CACHE_TTL;

/**
 * How long (ms) a settled value-help search is reused for an identical
 * search on the same client. Default 5000. `0` shares only searches still in
 * flight; a negative value turns sharing off. Server-side rendering never
 * shares (one process serves many viewers).
 */
export function setValueHelpCacheTtl(ms: number): void {
  cacheTtl = ms;
}

/**
 * The dictionaries' data changed: drop shared value-help search results — for
 * one `client`, or for every client when omitted — and mark
 * the texts of codes read from them stale: a code keeps its text until it is
 * read again (one batched request), then the new text replaces it. The
 * labels the bindings resolved stay (they are metadata); a dictionary whose
 * `/meta` failed is asked again. Mounted views read their texts again, and a
 * distinct-values pager its first page. Call after writing to
 * a dictionary outside the built-in table actions.
 */
export function invalidateValueHelpCache(client?: ClientLike): void {
  staleValueHelpTexts(client);
}

/** Cache key of a plain-JSON request; `undefined` when it holds anything else (never shared). */
function requestKey(request: Record<string, unknown>): string | undefined {
  let plain = true;
  try {
    const key = JSON.stringify(request, (_k, v: unknown) => {
      if (typeof v === "function" || typeof v === "symbol") plain = false;
      else if (v !== null && typeof v === "object" && !Array.isArray(v)) {
        const proto = Object.getPrototypeOf(v) as unknown;
        if (proto !== Object.prototype && proto !== null) plain = false;
      }
      return v;
    });
    return plain ? key : undefined;
  } catch {
    return undefined;
  }
}

function sharedQuery(
  client: ClientLike,
  request: Record<string, unknown>,
): Promise<Record<string, unknown>[]> {
  const run = () => client.query(request as any) as Promise<Record<string, unknown>[]>;
  if (cacheTtl < 0 || typeof window === "undefined") return run();
  const key = requestKey(request);
  if (key === undefined) return run();
  const byKey = clientStore(client).searches;
  const hit = byKey.get(key);
  const time = now();
  const live = ({ settledAt }: SharedSearch) =>
    settledAt === undefined || time - settledAt < cacheTtl;
  if (hit && live(hit)) return hit.promise;
  // Every search term is a key of its own: none outlives its use.
  for (const [k, old] of byKey) if (!live(old)) byKey.delete(k);
  const entry: SharedSearch = {
    promise: run().then(
      (items) => {
        entry.settledAt = now();
        return items;
      },
      (err: unknown) => {
        if (byKey.get(key) === entry) byKey.delete(key);
        throw err;
      },
    ),
  };
  byKey.set(key, entry);
  return entry.promise;
}

/**
 * Value-help query client. Wraps a `Client` from `@atscript/db-client`
 * with FK-specific search logic (regex fallback for non-searchable tables,
 * $select scoping).
 *
 * Consumers resolve the target's metadata once via `resolveValueHelp(url)`
 * and pass the resulting `ResolvedValueHelp` to `search()`. A binding's
 * `valueHelpSource` searches through it and fills the texts of its codes.
 *
 * Identical searches on the same `Client` are shared (see
 * {@link setValueHelpCacheTtl}).
 */
export class ValueHelpClient {
  private readonly _client: ClientLike;

  constructor(client: ClientLike) {
    this._client = client;
  }

  /**
   * Search the target with value-help semantics.
   *
   * - If target is searchable → sends `$search` (server full-text)
   * - If not searchable → sends `$or` of the beginnings of the select fields and of a text key,
   *   or an exact match of any other key, of the fields the server filters
   */
  async search(
    resolved: ResolvedValueHelp,
    opts?: ValueHelpSearchOptions,
  ): Promise<ValueHelpResult> {
    const mode = opts?.mode ?? "form";
    const limit = opts?.limit ?? 20;
    const valueField = opts?.valueField ?? opts?.info?.targetField;
    const text = opts?.text;
    const scope = opts?.filter;
    const selectFields = valueHelpSelect(resolved, opts?.info, mode, valueField);
    if (opts?.select)
      for (const f of opts.select) if (!selectFields.includes(f)) selectFields.push(f);
    const controls: Record<string, unknown> = { $select: selectFields, $limit: limit };

    let filter: FilterExpr | undefined = scope;
    if (text) {
      if (resolved.searchable) {
        controls.$search = text;
      } else {
        // Non-searchable: `$or` regex across the dictionary's own fields (key, label,
        // description — never the columns or fill targets) + a match on the value key
        const keyField = valueField ?? resolved.primaryKeys[0] ?? resolved.labelField;
        const fields = computeSelectFields(resolved, mode, valueField);
        const search = buildOrFilter(text, fields, keyField, resolved);
        // Text no field can match (a name against a numeric dictionary, or none the
        // server filters): nothing to ask.
        if (!search) return { items: [] };
        filter = mergeFilters(scope, search);
      }
    }

    const items = await sharedQuery(this._client, { ...(filter && { filter }), controls });
    // Each caller gets its own array (the rows themselves are shared).
    return { items: Array.isArray(items) ? items.slice() : items };
  }
}

/**
 * The fields every value-help read selects — the one rule for the form picker,
 * the dropdown and the table's filter pickers: the dictionary's
 * keys, label and description (and its `@ui.dict.attr` fields in `"filter"`
 * mode), the committed `targetField` (`valueField` overrides it), the
 * binding's `columns` and the target fields of its `fill`. A field of the binding that the
 * dictionary's `/meta` does not list is left out, as the server would refuse the whole read.
 */
export function valueHelpSelect(
  resolved: ResolvedValueHelp,
  info?: Pick<ValueHelpInfo, "targetField" | "columns" | "fill">,
  mode: "form" | "filter" = "form",
  valueField: string | undefined = info?.targetField,
): string[] {
  const fields = new Set(computeSelectFields(resolved, mode, valueField));
  if (info?.targetField) fields.add(info.targetField);
  const unread: string[] = [];
  for (const path of [...(info?.columns ?? []), ...(info?.fill ?? []).map((f) => f.target)]) {
    if (readsField(resolved, path)) fields.add(path);
    else if (!fields.has(path)) unread.push(path);
  }
  if (DEV && unread.length > 0) warnUnread(resolved.url, unread);
  return [...fields];
}

const warnedUnread = new Set<string>();
function warnUnread(url: string, paths: string[]): void {
  const names = quoted(paths);
  const key = `${url} ${names}`;
  if (warnedUnread.has(key)) return;
  warnedUnread.add(key);
  console.warn(
    `[atscript-ui] The dictionary at ${url} does not list ${names} in its /meta, so a picker neither shows nor fills from there: the user may not read it, or it does not exist.`,
  );
}

/**
 * The dictionary's own fields of a value-help query: in `"filter"` mode its
 * dictionary view (`valueHelpDictPaths`), in `"form"` mode its keys, label and
 * description — always including the `valueField` the picker commits (a
 * unique non-PK field is otherwise never fetched).
 */
function computeSelectFields(
  resolved: ResolvedValueHelp,
  mode: "form" | "filter",
  valueField?: string,
): string[] {
  const fields =
    mode === "filter"
      ? [...valueHelpDictPaths(resolved)]
      : [...resolved.primaryKeys, resolved.labelField];
  if (valueField) fields.push(valueField);
  if (resolved.descrField) fields.push(resolved.descrField);
  return [...new Set(fields)];
}

/** Storage kinds that are texts. */
const TEXTS: readonly (ColumnValueKind | undefined)[] = ["string", "date", "isoDate"];
/** Storage kinds the server matches text against (`$regex`): strings and whole numbers. */
const TEXT_MATCHED: ReadonlySet<ColumnValueKind | undefined> = new Set([...TEXTS, "integer"]);

/**
 * Build a Uniquery `$or` filter for value-help search across multiple fields:
 * a case-insensitive prefix `$regex` on each field the server matches text
 * against, a key that is a text included. Any other key is matched exactly — typed by its storage
 * kind, and only when `text` is a value of it (the server refuses `"Acme"` against a
 * numeric key or a UUID, and the whole `$or` with it). Only fields `/meta` lists as
 * filterable (when it marks any), with the operator sent (`filterOps`), take
 * part, for the same reason. `undefined` when no condition is
 * left. A field `targetType` does not describe keeps the old typing: regex, and
 * a number key when the text is one.
 */
function buildOrFilter(
  text: string,
  fields: string[],
  keyField: string,
  { targetType, filterableFields, filterOps }: ResolvedValueHelp,
): Record<string, unknown> | undefined {
  const props = (targetType?.type as { props?: Map<string, TAtscriptAnnotatedType> } | undefined)
    ?.props;
  const escaped = escapeRegex(text);
  const conditions: Record<string, unknown>[] = [];
  const takes = (field: string, op: string) =>
    (filterableFields.length === 0 || filterableFields.includes(field)) &&
    (filterOps?.[field]?.includes(op) ?? true);

  const beginsWith = (field: string) => ({ [field]: { $regex: `/^${escaped}/i` } });

  for (const field of fields) {
    if (field === keyField || !takes(field, "$regex")) continue;
    const prop = props?.get(field);
    if (!prop || TEXT_MATCHED.has(inferValueKind(prop))) conditions.push(beginsWith(field));
  }

  const keyProp = props?.get(keyField);
  if (
    keyProp &&
    TEXTS.includes(inferValueKind(keyProp)) &&
    takes(keyField, "$regex") &&
    // MongoDB matches no pattern against an ObjectId, and its `/meta` does not tell.
    formatOf(keyProp) !== "objectId"
  ) {
    conditions.push(beginsWith(keyField));
  } else {
    const key = takes(keyField, "$eq") ? keyComparand(text, keyProp) : undefined;
    if (key !== undefined) conditions.push({ [keyField]: key });
  }

  return conditions.length > 0 ? { $or: conditions } : undefined;
}

/** `text` as a value of the key field, or `undefined` when it is none. */
function keyComparand(text: string, prop: TAtscriptAnnotatedType | undefined): unknown {
  if (!prop) {
    const n = Number(text);
    return Number.isNaN(n) ? text : n;
  }
  const kind = inferValueKind(prop);
  switch (kind) {
    case "number":
    case "integer":
    case "decimal":
    case "long":
    case "timestamp":
      return coerceNumericText(text, kind);
    case "boolean":
      return undefined;
    default: {
      const format = formatOf(prop);
      return format ? formattedText(text, prop, format) : text;
    }
  }
}

/** The formats of a text for which databases have a type of their own (the tag of the primitive). */
const TYPED_FORMATS = ["uuid", "date", "isoDate", "ipv4", "ipv6", "ip", "objectId"] as const;
type TypedFormat = (typeof TYPED_FORMATS)[number];

/** Such a format of a field; `undefined` for any other text, one with a pattern of the app included. */
function formatOf(prop: TAtscriptAnnotatedType): TypedFormat | undefined {
  const type = (soleValueMember(prop) ?? prop).type as Partial<TAtscriptTypeFinal>;
  const tags = type.tags as ReadonlySet<string> | undefined;
  return TYPED_FORMATS.find((format) => tags?.has(format));
}

/** `text` when it is a whole value of the format of `prop`: such a column refuses any other. */
function formattedText(
  text: string,
  prop: TAtscriptAnnotatedType,
  format: TypedFormat,
): string | undefined {
  const value = text.trim();
  if (!prop.validator().validate(value, true)) return undefined;
  if (format !== "date" && format !== "isoDate") return value;
  // The pattern of a date takes `2026-02-30`, and spellings only a text column holds.
  const day = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  const real = day && utcDay(+day[1]!, +day[2]!, +day[3]!) && !Number.isNaN(Date.parse(value));
  return real ? value : undefined;
}
