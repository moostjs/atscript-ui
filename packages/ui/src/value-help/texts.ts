import type { ClientLike, FilterExpr } from "@atscript/db-client";
import { mergeFilters } from "../shared/merge-filters";
import { codeOf, type ValueLabel, type ValueText } from "../shared/value-label";
import { clientStore, dropClientStores, staleClientStores, type ClientStore } from "./client-store";
import { valueHelpKey } from "./extract-ref";
import { valueHelpRowText } from "./options";
import type { ResolvedValueHelp } from "./resolve";
import { valueHelpSource, type ValueHelpSource, type ValueHelpSourceOptions } from "./source";
import type { ValueHelpInfo } from "./types";

// ── Texts of codes bound to a dictionary ─────
//
// A code bound to a dictionary (`@db.rel.FK` or `@ui.valueHelp`) shows the
// text of its dictionary row when the binding declares a label
// (`ResolvedValueHelp.label`). Texts are read by key through the binding's
// `valueHelpSource` — the client its pickers use: the codes asked for in one
// tick go out as one request per dictionary, binding scope and label field,
// and every answer — and every row a picker reads — lands in the client's
// store (a URL and UI locale; `clientStore`), next to its shared searches. A
// data drop (`invalidateValueHelpCache`) turns them stale, a reset
// (`resetMetaCache`) drops them.

/** Codes per request: a lookup is a GET, the codes travel in its URL. */
const LOOKUP_BATCH = 50;
/** Texts kept per dictionary, binding scope and label field; the least recently read go first. */
const MAX_TEXTS = 10_000;
/** A failed lookup (no access, no network) asks again after this long (ms). */
const RETRY_MS = 30_000;

/** A code's text: `null` when no row holds it or its text is empty; a promise while asked. */
type TextSlot = string | null | Promise<void>;

/** The codes one tick asks for. */
interface Batch {
  /** Code → the value as the row holds it (a number key stays a number in the filter). */
  values: Map<string, unknown>;
  done: Promise<void>;
  settle: () => void;
}

/**
 * The texts of a dictionary's codes in one binding scope: read through
 * `client` by its `key` field, from its label `field`.
 */
export interface Texts {
  client: ClientLike;
  /** The binding it serves (`valueHelpKey`), as {@link onValueHelpTexts} reports it. */
  binding: string;
  key: string;
  field: string;
  /** The binding's static scope (`ValueHelpInfo.filter`), AND'd into every lookup. */
  filter?: FilterExpr;
  /** Texts by code, least recently read first. */
  slots: Map<string, TextSlot>;
  /** The slots before the last data drop: a code shows its text until read again. */
  stale?: Map<string, TextSlot>;
  /** This tick's codes to read. */
  batch?: Batch;
  /** After a failed lookup: the wait before a new one — none while it runs. */
  retry?: ReturnType<typeof setTimeout>;
}

/** How {@link valueHelpText} reads. */
export type ValueHelpTextOptions = ValueHelpSourceOptions & {
  /**
   * Only a text already known — no lookup: for a value still being typed (a
   * draft filter chip). The rows the pickers read are known.
   */
  peek?: boolean;
};

/**
 * Per binding (`labelId`): the label its codes show; `null` for none — also
 * when the dictionary's `/meta` failed, so no read asks for it again until
 * the cache is dropped; a promise while resolving.
 */
let labels = new Map<string, ValueLabel | null | Promise<ValueLabel | null>>();
/** Why the `/meta` of a binding's dictionary could not be read, by its `labelId`. */
let labelErrors = new Map<string, unknown>();
/** The error of a tick's lookup that failed, in part or as a whole, by what its codes wait on. */
const lookupErrors = new WeakMap<Promise<void>, { error: unknown }>();
/** The sources texts were read through: their `/meta` failing fails their binding's label. */
const watched = new WeakSet<ValueHelpSource>();
/** Those that wait to ask again after a failed lookup. */
const waiting = new Set<Texts>();
const listeners = new Set<(binding?: string) => void>();

/** What a binding's label depends on: its dictionary and key, its own label, its host scope. */
function labelId(info: ValueHelpInfo): string {
  const { label } = info;
  const host = info.hostFilter ? "host" : "";
  return `${valueHelpKey(info)}\0${label?.field ?? ""}\0${label?.arrangement ?? ""}\0${host}`;
}

/** The texts of the codes `info` binds, in its scope, read through `store`'s client from `field`. */
function textsOf(store: ClientStore, info: ValueHelpInfo, field: string): Texts {
  const scope = info.filter ? JSON.stringify(info.filter) : "";
  const id = `${info.targetField}\0${field}\0${scope}`;
  let texts = store.texts.get(id);
  if (!texts) {
    texts = {
      client: store.client,
      binding: valueHelpKey(info),
      key: info.targetField,
      field,
      filter: info.filter,
      slots: new Map(),
      stale: store.stale?.get(id)?.slots,
    };
    store.texts.set(id, texts);
  }
  return texts;
}

/**
 * {@link textsOf} the client `info`'s source reads with. A dictionary entry
 * made again (evicted, another UI locale) whose `/meta` fails ends the label
 * of every binding read through it: their codes show alone until the next
 * drop, never asked again on each read.
 */
function textsFor(
  info: ValueHelpInfo,
  id: string,
  label: ValueLabel,
  options: ValueHelpSourceOptions | undefined,
): Texts {
  const source = valueHelpSource(info, options);
  if (!watched.has(source)) {
    watched.add(source);
    const map = labels;
    const errors = labelErrors;
    source.entry.meta.catch((error: unknown) => {
      map.set(id, null);
      errors.set(id, error);
    });
  }
  return textsOf(clientStore(source.entry.client), info, label.field);
}

/**
 * The label a binding's codes show by key: none for a dictionary keyed by
 * more than one field, nor for a binding scoped by host values
 * (`ValueHelpInfo.hostFilter`) whose key is not the dictionary's single
 * primary key — such a code names no one row a batched lookup can find.
 */
function codeLabel(resolved: ResolvedValueHelp, info: ValueHelpInfo): ValueLabel | undefined {
  const keys = resolved.primaryKeys;
  if (keys.length > 1 || (info.hostFilter && keys[0] !== info.targetField)) return undefined;
  return resolved.label;
}

function notify(binding?: string): void {
  for (const listener of listeners) listener(binding);
}

/**
 * The label a binding's codes show, resolved once per binding: its
 * `ResolvedValueHelp.label`; `null` without one, after a failed `/meta` read,
 * or when its codes cannot be read by key (`codeLabel`).
 */
function labelOf(
  info: ValueHelpInfo,
  id: string,
  options: ValueHelpSourceOptions | undefined,
): ValueLabel | null | Promise<ValueLabel | null> {
  let label = labels.get(id);
  if (label === undefined) {
    const errors = labelErrors;
    errors.delete(id);
    const pending = valueHelpSource(info, options)
      .resolve()
      .then(
        (r) => codeLabel(r, info) ?? null,
        (error: unknown) => {
          errors.set(id, error);
          return null;
        },
      );
    labels.set(id, (label = pending));
    void pending.then((resolved) => {
      if (labels.get(id) !== pending) return; // dropped meanwhile
      labels.set(id, resolved);
      if (resolved) notify(valueHelpKey(info));
    });
  }
  return label;
}

/** Sets the slot of `code` as the most recently read. */
function touch(slots: Map<string, TextSlot>, code: string, slot: TextSlot): void {
  slots.delete(code);
  slots.set(code, slot);
}

/** Drops the least recently read settled texts beyond {@link MAX_TEXTS}. */
function trim(slots: Map<string, TextSlot>): void {
  if (slots.size <= MAX_TEXTS) return;
  for (const [code, slot] of slots) {
    if (!(slot instanceof Promise)) slots.delete(code);
    if (slots.size <= MAX_TEXTS) return;
  }
}

/**
 * The texts `rows` give their codes (`key`) from `field`: a code several rows
 * give different texts is ambiguous and gets none (`null`) — never the first
 * row's. A row without the field gives nothing.
 */
function rowTexts(
  rows: readonly Record<string, unknown>[],
  key: string,
  field: string,
): Map<string, string | null> {
  const texts = new Map<string, string | null>();
  for (const row of rows) {
    const code = codeOf(row[key]);
    if (code === undefined || !(field in row)) continue;
    const text = valueHelpRowText({ labelField: field }, row).label ?? null;
    const known = texts.get(code);
    texts.set(code, known === undefined || known === text ? text : null);
  }
  return texts;
}

/**
 * Ask for the text of `code`: it joins this tick's batch of `texts`, read
 * once the tick's reads have queued their codes. Nothing while a failed
 * lookup waits to retry, unless asked `now`. Returns what the code's slot waits on.
 */
function ask(texts: Texts, code: string, value: unknown, now = false): Promise<void> | undefined {
  if (texts.retry !== undefined && !now) return undefined;
  let batch = texts.batch;
  if (!batch) {
    let settle!: () => void;
    const done = new Promise<void>((resolve) => (settle = resolve));
    const created: Batch = { values: new Map(), done, settle };
    texts.batch = batch = created;
    queueMicrotask(() => {
      texts.batch = undefined;
      void lookup(texts, created);
    });
  }
  batch.values.set(code, value);
  texts.slots.set(code, batch.done);
  return batch.done;
}

async function lookup(texts: Texts, batch: Batch): Promise<void> {
  const { client, key, field, filter, slots } = texts;
  const { done } = batch;
  const entries = [...batch.values];
  const select = key === field ? [key] : [key, field];
  let failed = false;
  let notifyViews = false;
  const requests: Promise<void>[] = [];
  for (let i = 0; i < entries.length; i += LOOKUP_BATCH) {
    const chunk = entries.slice(i, i + LOOKUP_BATCH);
    const codes = { [key]: { $in: chunk.map(([, value]) => value) } };
    // Bounded, never a backend's default (a service may cap `$top` lower): a key gives one row
    // per code; one that is not unique may give more — an ambiguous code is told within it.
    const request = {
      // the scope AND the codes
      filter: mergeFilters(filter, codes),
      controls: { $select: select, $limit: chunk.length * 2 },
    };
    requests.push(
      // through `then`: a client that throws instead of rejecting fails the chunk alike
      Promise.resolve()
        .then(() => client.query(request as never) as Promise<Record<string, unknown>[]>)
        .then((rows) => {
          const found = rowTexts(rows, key, field);
          for (const [code] of chunk) {
            // a picker's rows may have answered meanwhile
            if (slots.get(code) !== done) continue;
            // a code the answer lacks: no row holds it
            const text = found.get(code) ?? null;
            slots.set(code, text);
            // views show a code alone, or its stale text, until a text lands or the stale
            // one goes (`texts.stale` read now: a later data drop clears it)
            if (text !== null || typeof texts.stale?.get(code) === "string") notifyViews = true;
          }
        })
        .catch((error: unknown) => {
          // no access, no network: the codes show alone, asked again after a while
          failed = true;
          lookupErrors.set(done, { error });
          for (const [code] of chunk) if (slots.get(code) === done) slots.delete(code);
        }),
    );
  }
  await Promise.all(requests);
  // A view that never reads again (a static table) still gets the texts: once it may
  // ask again, the binding's views read again. Lookups run in the browser only.
  if (failed) {
    waiting.add(texts);
    texts.retry ??= setTimeout(() => {
      endWait(texts);
      notify(texts.binding);
    }, RETRY_MS);
  } else if (texts.retry !== undefined) {
    // It answers again, asked by one that did not wait: the others need not either.
    endWait(texts);
    notifyViews = true;
  }
  trim(slots);
  batch.settle();
  if (notifyViews) notify(texts.binding);
}

function endWait(texts: Texts): void {
  clearTimeout(texts.retry);
  texts.retry = undefined;
  waiting.delete(texts);
}

/**
 * The server can be reached again: what failed is asked for now, not after a while, and a dictionary
 * whose `/meta` could not be read once more. Without a failure it does nothing.
 *
 * @internal Shared with `@atscript/ui-core`.
 */
export function retryValueHelpTexts(): void {
  if (waiting.size === 0 && labelErrors.size === 0) return;
  for (const texts of waiting) endWait(texts);
  for (const id of labelErrors.keys()) labels.delete(id);
  labelErrors.clear();
  notify();
}

/**
 * The dictionary text of a code bound by `info`: its row's
 * value of the binding's label — `@ui.valueHelp.label`, else the
 * dictionary's `@ui.dict.label` — in the binding's scope (its static
 * `@ui.valueHelp` filter), with the arrangement to show it in
 * (`displayValue` puts the two together). `undefined` while it loads, and for
 * good when neither label is declared, the label field is not readable, the
 * dictionary is keyed by more than one field, the binding's filter refers to
 * host values and its key is not the dictionary's single primary key, its
 * `/meta` cannot be read, no row holds the code, several rows hold it with
 * different texts, or its text is empty: the code then shows alone. A failed
 * lookup is asked again after a while.
 *
 * A miss asks for it: the misses of one tick are read in one request per
 * dictionary and scope (`$filter` the key `$in` the codes, AND the scope;
 * `$select` the key and the label field), through the binding's
 * `valueHelpSource` (`options`); the rows the pickers read fill the same
 * cache. `options.peek` reads only the texts already known: no lookup. After a
 * data drop (`invalidateValueHelpCache`) a code keeps its text until read
 * again; the read's answer replaces it, or drops it when it finds none.
 * {@link onValueHelpTexts} reports texts that land or go, so a view can read
 * again.
 * In the browser only: a server render shows codes.
 */
export function valueHelpText(
  info: ValueHelpInfo,
  value: unknown,
  options?: ValueHelpTextOptions,
): ValueText | undefined {
  const code = codeOf(value);
  if (code === undefined || typeof window === "undefined") return undefined;
  const id = labelId(info);
  const label = labelOf(info, id, options);
  if (!label || label instanceof Promise) return undefined;
  const texts = textsFor(info, id, label, options);
  const slot = texts.slots.get(code);
  if (slot === undefined && !options?.peek) void ask(texts, code, value);
  // known, or stale until read again
  const text = slot === undefined || slot instanceof Promise ? texts.stale?.get(code) : slot;
  if (typeof text !== "string") return undefined;
  // read now: the last to go
  if (text === slot) touch(texts.slots, code, slot);
  return { text, arrangement: label.arrangement };
}

/**
 * Loads the texts of `values` bound by `info` in one batched read: resolves
 * once {@link valueHelpText} knows each of them — before
 * an export writes its rows, or as a table's rows land. Without a code among
 * them it reads nothing, not even the dictionary's `/meta`. Never rejects.
 */
export function loadValueHelpTexts(
  info: ValueHelpInfo,
  values: Iterable<unknown>,
  options?: ValueHelpSourceOptions,
): Promise<void> {
  return loadTexts(info, values, options, false);
}

/**
 * {@link loadValueHelpTexts} for a reader that has to know: rejects with the error of the server when
 * a text could not be read, and asks at once for what has failed before, only for the codes that
 * still miss their text.
 */
export function readValueHelpTexts(
  info: ValueHelpInfo,
  values: Iterable<unknown>,
  options?: ValueHelpSourceOptions,
): Promise<void> {
  return loadTexts(info, values, options, true);
}

async function loadTexts(
  info: ValueHelpInfo,
  values: Iterable<unknown>,
  options: ValueHelpSourceOptions | undefined,
  isStrict: boolean,
): Promise<void> {
  if (typeof window === "undefined") return;
  const codes = new Map<string, unknown>();
  for (const value of values) {
    const code = codeOf(value);
    if (code !== undefined) codes.set(code, value);
  }
  if (codes.size === 0) return;
  const id = labelId(info);
  if (isStrict && labels.get(id) === null && labelErrors.has(id)) labels.delete(id);
  const label = await labelOf(info, id, options);
  if (!label) {
    if (isStrict && labelErrors.has(id)) throw labelErrors.get(id);
    return;
  }
  const texts = textsFor(info, id, label, options);
  const waits = new Set<Promise<void>>();
  for (const [code, value] of codes) {
    const slot = texts.slots.get(code);
    const wait = slot === undefined ? ask(texts, code, value, isStrict) : slot;
    if (wait instanceof Promise) waits.add(wait);
    // Asked for now: not among the first to go when others come in before it is read.
    else if (slot !== undefined) touch(texts.slots, code, slot);
  }
  await Promise.all(waits);
  if (!isStrict || ![...codes.keys()].some((code) => texts.slots.get(code) === undefined)) return;
  for (const wait of waits) {
    const failure = lookupErrors.get(wait);
    if (failure) throw failure.error;
  }
}

/**
 * Run `listener` whenever texts arrive, a stale text goes or the cache is
 * dropped, so a view reading {@link valueHelpText} reads again: with the
 * binding whose texts arrived or went (`valueHelpKey`), with none when the
 * cache was dropped. Returns the unsubscribe function.
 */
export function onValueHelpTexts(listener: (binding?: string) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Picker rows fill the cache: the rows of a binding's search or picker page,
 * with its label field, land in the texts of that binding's scope in `store`
 * — the client's store when the read began, so rows read before a data drop
 * land in the stale one.
 *
 * @internal
 */
export function feedValueHelpTexts(
  store: ClientStore,
  info: ValueHelpInfo,
  resolved: ResolvedValueHelp,
  rows: readonly Record<string, unknown>[] | undefined,
): void {
  const label = codeLabel(resolved, info);
  if (!label || !Array.isArray(rows)) return;
  const { slots } = textsOf(store, info, label.field);
  let changed = false;
  for (const [code, text] of rowTexts(rows, info.targetField, label.field)) {
    const prev = slots.get(code);
    if (prev === text) continue;
    touch(slots, code, text);
    // a code no view has read yet re-renders nothing
    if (prev !== undefined) changed = true;
  }
  trim(slots);
  if (changed) notify(valueHelpKey(info));
}

/**
 * The data of `client`'s dictionary, or of every one, changed
 * (`invalidateValueHelpCache`): its store goes stale (`staleClientStores`:
 * its searches go, its texts show until read again), the labels stay — a
 * binding whose label failed is asked again; mounted views read again.
 *
 * @internal
 */
export function staleValueHelpTexts(client?: ClientLike): void {
  staleClientStores(client);
  for (const [id, label] of labels) if (label === null) labels.delete(id);
  notify();
}

/**
 * A reset (`resetMetaCache`: another viewer): every client's store and every
 * binding's label go; mounted views read again.
 *
 * @internal
 */
export function resetValueHelpTexts(): void {
  dropClientStores();
  waiting.clear();
  labels = new Map();
  labelErrors = new Map();
  notify();
}
