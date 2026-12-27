import type { TAtscriptAnnotatedType, TAtscriptTypeObject } from "@atscript/typescript/utils";
import { isNavRelation } from "@atscript/db/validator";
import type { FormArrayFieldDef, FormDef, FormFieldDef, FormObjectFieldDef } from "./types";
import { isArrayField, isObjectField } from "./types";
import {
  type FormDiffOptions,
  type FormFieldChange,
  buildFormDiff,
  matchRows,
  rowKey,
  rowKeyProps,
} from "./diff";
import { visitRefAmounts, withDigits } from "./amount";
import { deepClone } from "./clone";
import { deepEqual } from "./deep-equal";
import { isPathDirty } from "./dirty";
import { resolveOriginalProp } from "./create-form-def";
import { deleteByPath, getByPath, isPlainObject, setByPath } from "./path-utils";

// ── Public contract ──────────────────────────────────────────

/** Options for {@link buildFormRebase}. */
export interface FormRebaseOptions {
  /**
   * How to resolve a field changed on BOTH sides (local edit vs. upstream
   * edit) to a different value:
   * - `'ours'` (default) — keep the local edit, discard upstream's value.
   * - `'theirs'` — take upstream's value, discard the local edit.
   *
   * A field changed on both sides to the SAME value is never a conflict.
   *
   * The rows of a related table (`@db.rel.from` / `.via`) are merged one by one: only a row
   * that both sides changed differently, or one changed and the other removed, is a conflict,
   * and the rows upstream has added stay.
   */
  conflict?: "ours" | "theirs";
}

/** Result of {@link buildFormRebase}. */
export interface FormRebaseResult {
  /**
   * The rebased WRAPPED form-data container (`{ value }`). Always a fresh deep
   * clone of `upstream` with the local diff reapplied — never aliases any
   * input container.
   */
  next: Record<string, unknown>;
  /**
   * The new baseline: `upstream` — with the related rows of the old baseline where the local
   * side changed them and `upstream` was read without them (`$with`), as nothing is known of
   * them then.
   */
  baseline: Record<string, unknown>;
  /**
   * Paths that were changed on both sides to different values (same-path
   * conflicts), plus paths of an object one side cleared while the other changed
   * something under it (ancestor-clear conflicts). A list counts as a whole: `lines`, not
   * `lines.0.qty`. De-duplicated.
   */
  conflicts: string[];
  /**
   * The diff of `next` against the NEW baseline ({@link baseline}) — i.e. exactly the
   * changes that survive on top of upstream. Empty `[]` when the rebased form
   * equals upstream (a fully clean / fully reverted rebase).
   *
   * The returned `reapplied` does NOT alias the returned `next`, so installing
   * `next` as live form data never retroactively mutates the returned change set.
   */
  reapplied: FormFieldChange[];
}

// ── Entry point ──────────────────────────────────────────────

/**
 * Pure 3-way rebase for a change-tracked form. Given the current baseline `B0`,
 * the live form `C`, and a fresh upstream `U`, produces the form rewritten as
 * `U` + the local diff (`C` vs `B0`) reapplied on top:
 *
 * - Fields the user never touched adopt upstream's value.
 * - Local edits survive (reapplied onto the upstream clone).
 * - Fields changed on BOTH sides to different values are conflicts, resolved by
 *   `opts.conflict` (`'ours'` keeps local, `'theirs'` takes upstream).
 * - An amount stored in the smallest unit of a currency beside it (`@db.amount.minor.ref`)
 *   stays that amount when the other side changed the currency: 25.00 € → 25 ¥.
 * - Related rows are merged row by row, by the primary key of their table. When the record
 *   points to another `@db.rel.to` row upstream, local edits of the old one are dropped and are
 *   a conflict in either mode: they were not meant for the new one.
 *
 * All inputs are WRAPPED form-data containers (`{ value: domainData }`). The
 * result `next` is a fresh container; no input is mutated.
 *
 * `diffOptions` are forwarded to BOTH internal `buildFormDiff` passes so the
 * same field exclusions apply (notably the `@db.column.version` column and the
 * `$cas` policy) on the local and upstream sides — keep them identical to the
 * options the caller uses for its own change tracking.
 */
export function buildFormRebase(
  def: FormDef,
  baseline: Record<string, unknown>,
  current: Record<string, unknown>,
  upstream: Record<string, unknown>,
  opts?: FormRebaseOptions,
  diffOptions?: FormDiffOptions,
): FormRebaseResult {
  const conflictMode = opts?.conflict ?? "ours";

  // a. Local edits (revert-aware): B0 → C.
  const local = buildFormDiff(def, baseline, current, diffOptions).changes;

  upstream = withKnownRows(def, baseline, upstream, local);

  // b. Upstream edits (revert-aware): B0 → U, indexed by path.
  const upstreamChanges = buildFormDiff(def, baseline, upstream, diffOptions).changes;
  const upstreamByPath = new Map<string, FormFieldChange>();
  for (const uc of upstreamChanges) upstreamByPath.set(uc.path, uc);

  // c. Start from a clone of upstream — untouched fields already carry U's value.
  const next = deepClone(upstream);

  // Collected WITH duplicates (one cleared ancestor is hit once per change beneath
  // it); de-duplicated in a single pass at the return (insertion order kept).
  const conflicts: string[] = [];
  // What `next` has from the local side.
  const ours: string[] = [];

  // d. Reapply each local change onto `next`, classifying conflicts.
  for (const change of local) {
    const list = relatedListAt(def, change.path);
    if (list) {
      const merged = mergeRows(
        list,
        change.before,
        change.after,
        getByPath(upstream, change.path),
        conflictMode,
      );
      if (merged.conflict) conflicts.push(change.path);
      setByPath(next, change.path, merged.rows);
      continue;
    }

    const repointed = repointedRow(def, change.path, baseline, upstream);
    if (repointed !== undefined) {
      conflicts.push(repointed);
      continue;
    }

    // UPSTREAM ANCESTOR-CLEAR (checked FIRST): upstream nulled a parent
    // object/array that local edited something under. A leaf set into a cleared
    // parent would forge a partial object, so the conflict is the cleared
    // ANCESTOR — the whole subtree, recorded once per ancestor.
    // Unless local removed that object too, or one around it.
    const clearedUpstream = findUnsetAncestor(change.path, baseline, upstream);
    const clearedLocally = findUnsetAncestor(change.path, baseline, current);
    if (
      clearedUpstream !== undefined &&
      (clearedLocally === undefined || clearedLocally.length > clearedUpstream.length)
    ) {
      conflicts.push(clearedUpstream);
      if (conflictMode === "ours") {
        // Restore the WHOLE local subtree (no partials).
        ours.push(clearedUpstream);
        setByPath(next, clearedUpstream, deepClone(getByPath(current, clearedUpstream)));
      }
      // 'theirs' → leave upstream's null. Either way, skip the per-leaf reapply.
      continue;
    }

    // LOCAL ANCESTOR-CLEAR, the mirror: the user removed a whole object. The
    // diff reports it at the object's path; an object rendered inline is no
    // field of its own, so its removal shows as its leaves — taken as one here.
    const lc: FormFieldChange =
      clearedLocally === undefined
        ? change
        : {
            path: clearedLocally,
            kind: "set",
            before: getByPath(baseline, clearedLocally),
            after: getByPath(current, clearedLocally),
          };

    // BOTH SIDES touched the path — or upstream something inside the object
    // local removed. Only a CONFLICT when the two sides landed DIFFERENT
    // values. Equal after-values (by the field's type: a `decimal` "36.00"
    // equals "36") are NOT a conflict — `next` already holds upstream's value
    // from the clone, so nothing to reapply.
    if (isPathDirty(upstreamChanges, lc.path)) {
      const uc = upstreamByPath.get(lc.path);
      const theirs = uc ? uc.after : getByPath(upstream, lc.path);
      if (deepEqual(lc.after, theirs, changeType(def, lc.path))) continue;
      conflicts.push(lc.path);
      // 'theirs' → leave `next` at upstream's value (already in the clone).
      if (conflictMode === "theirs") continue;
    }

    // Inside an object local added and upstream holds none of: it goes in WHOLE.
    // Its `""` leaves are no change (`""` over unset), so the list lacks them.
    const added = findUnsetAncestor(lc.path, current, baseline, upstream);
    if (added !== undefined) {
      ours.push(added);
      setByPath(next, added, deepClone(getByPath(current, added)));
      continue;
    }

    // Local-only change, or 'ours' — reapply onto `next`.
    ours.push(lc.path);
    writeChange(next, { ...lc, after: deepClone(lc.after) });
  }
  keepAmounts(def, next, (path) =>
    ours.some((own) => path === own || path.startsWith(`${own}.`)) ? current : upstream,
  );

  // (e) The surviving diff on top of the new baseline (== upstream). Diff against
  // a CLONE of `next` so `reapplied` never aliases the returned `next`: the caller
  // installs `next` as live form data, and a later edit would otherwise mutate the
  // already-returned change set. This mirrors vue-form's `getChanges()`, which
  // de-aliases by diffing against a frozen clone of current. (`before` values still
  // reference `upstream` — the new baseline — exactly like `getChanges()[].before`
  // references the baseline; that shared, read-only aliasing is the accepted contract.)
  const reapplied = buildFormDiff(def, upstream, deepClone(next), diffOptions).changes;

  return { next, baseline: upstream, conflicts: [...new Set(conflicts)], reapplied };
}

/**
 * An amount in the smallest unit and its currency may come from two sides of a merge: the stored
 * number then gets the digits of the currency it has now. `sideOf` says where the value at a path
 * is from. The rows of a list come from one side, or are merged one by one ({@link mergeRows}).
 */
function keepAmounts(
  def: FormDef,
  next: Record<string, unknown>,
  sideOf: (path: string) => Record<string, unknown>,
): void {
  const digitsAt = new Map<Record<string, unknown>, Map<string, number>>();
  const known = (side: Record<string, unknown>) => {
    let digits = digitsAt.get(side);
    if (!digits) {
      digitsAt.set(side, (digits = new Map()));
      visitRefAmounts(def, side, (a) => a.digits !== undefined && digits!.set(a.path, a.digits), {
        lists: false,
      });
    }
    return digits;
  };
  visitRefAmounts(
    def,
    next,
    (amount) => {
      const before = known(sideOf(amount.path)).get(amount.path);
      if (before === undefined || amount.digits === undefined || before === amount.digits) return;
      setByPath(next, amount.path, withDigits(amount, before, amount.digits));
    },
    { lists: false },
  );
}

/** Writes one change onto form data; a value unset to `undefined` leaves no own key behind. */
export function writeChange(data: Record<string, unknown>, change: FormFieldChange): void {
  if (change.kind === "set" && change.after === undefined) deleteByPath(data, change.path);
  else setByPath(data, change.path, change.after);
}

// ── Related rows ─────────────────────────────────────────────

/** The field at `path`, reached through objects only. */
function fieldAt(def: FormDef, path: string): FormFieldDef | undefined {
  for (const field of def.fields) {
    if (field.path === path) return field;
    if (isObjectField(field) && path.startsWith(`${field.path}.`)) {
      return fieldAt(field.objectDef, path.slice(field.path.length + 1));
    }
  }
  return undefined;
}

/** The field at `path` when it is a list of rows of a related table. */
export function relatedListAt(def: FormDef, path: string): FormArrayFieldDef | undefined {
  const field = fieldAt(def, path);
  return field && isArrayField(field) && isNavRelation(field.prop) ? field : undefined;
}

/**
 * `upstream` with the related rows of `baseline` at the fields `local` changed and `upstream`
 * was read without: a list that is no array, a `@db.rel.to` row that is absent (`null`: none).
 */
function withKnownRows(
  def: FormDef,
  baseline: Record<string, unknown>,
  upstream: Record<string, unknown>,
  local: FormFieldChange[],
): Record<string, unknown> {
  if (!isPlainObject(upstream.value)) return upstream;
  let value = upstream.value;
  for (const { path, prop, type } of def.fields) {
    if (!isNavRelation(prop) || !isPathDirty(local, path)) continue;
    const known = getByPath(baseline, path);
    const loaded = type === "array" ? Array.isArray(value[path]) : value[path] !== undefined;
    if (loaded || known === undefined || known === null) continue;
    value = { ...value, [path]: deepClone(known) };
  }
  return value === upstream.value ? upstream : { ...upstream, value };
}

/**
 * The path of the `@db.rel.to` object around `path` that is another row in `upstream` than the one
 * in `baseline`, or one that `baseline` did not have.
 */
function repointedRow(
  def: FormDef,
  path: string,
  baseline: Record<string, unknown>,
  upstream: Record<string, unknown>,
): string | undefined {
  for (let dot = path.indexOf("."); dot !== -1; dot = path.indexOf(".", dot + 1)) {
    const at = path.slice(0, dot);
    const field = fieldAt(def, at);
    if (!field || !isObjectField(field) || !isNavRelation(field.prop)) continue;
    const [before, now] = [baseline, upstream].map((side) => getByPath(side, at));
    if (!isPlainObject(now)) continue;
    const keyProps = rowKeyProps(field.objectDef.type);
    if (rowKey(isPlainObject(before) ? before : {}, keyProps) !== rowKey(now, keyProps)) return at;
  }
  return undefined;
}

/**
 * The 3-way merge of a list of related rows, row by row ({@link matchRows}): `theirs` with what
 * `ours` changed against `base`. Rows that only `theirs` has stay. A row that one side changed
 * and the other removed is a conflict, and so is one both changed to different values, at the
 * field (`mode` decides). `theirs` without the rows (no array) → `ours`. No input is aliased.
 */
export function mergeRows(
  list: FormArrayFieldDef,
  base: unknown,
  ours: unknown,
  theirs: unknown,
  mode: "ours" | "theirs",
): { rows: unknown; conflict: boolean } {
  if (!Array.isArray(theirs)) return { rows: deepClone(ours), conflict: false };
  const { objectDef } = list.itemField as FormObjectFieldDef;
  const mine = matchRows(list, base, ours);
  const upstream = matchRows(list, base, theirs);
  const keyProps = rowKeyProps(list.itemType);
  const ourRow = new Map(mine.kept);
  const baseRow = new Map(upstream.kept.map(([before, row]) => [row, before]));
  // A row added on both sides, compared from nothing: with the same key, or the row of the user
  // that is stored since, by a save whose answer never came.
  const twice = keyProps.length > 0 ? matchRows(list, mine.added, upstream.added).kept : [];
  for (const [row, theirRow] of twice) {
    const nothing = {};
    baseRow.set(theirRow, nothing);
    ourRow.set(nothing, row);
  }

  let conflict = false;
  const rows: unknown[] = [];
  for (const row of theirs) {
    const before = baseRow.get(row);
    if (!before) {
      rows.push(deepClone(row));
      continue;
    }
    const [value, current, now] = [before, ourRow.get(before), row].map((r) => ({ value: r }));
    if (current!.value === undefined) {
      // A row the form has added and saved: what the server filled in is no change of it.
      const isStored = rowKey(before, keyProps) !== rowKey(row, keyProps);
      const changed = !isStored && buildFormDiff(objectDef, value!, now!).isDirty;
      if (changed) conflict = true;
      if (changed && mode === "theirs") rows.push(deepClone(row));
      continue;
    }
    const rebased = buildFormRebase(objectDef, value!, current!, now!, { conflict: mode });
    if (rebased.conflicts.length > 0) conflict = true;
    rows.push(rebased.next.value);
  }
  for (const before of upstream.removed) {
    const row = ourRow.get(before);
    if (!row || !buildFormDiff(objectDef, { value: before }, { value: row }).isDirty) continue;
    conflict = true;
    if (mode === "ours") rows.push(deepClone(row));
  }
  const both = new Set(twice.map(([row]) => row));
  for (const row of mine.added) if (!both.has(row)) rows.push(deepClone(row));
  return { rows, conflict };
}

/** The annotated type of the field a change `path` names (`""`: a single-leaf root form's own). */
function changeType(def: FormDef, path: string): TAtscriptAnnotatedType | undefined {
  return path === ""
    ? def.type
    : resolveOriginalProp(def.type as TAtscriptAnnotatedType<TAtscriptTypeObject>, path);
}

/**
 * Returns the SHALLOWEST strict ancestor of `leafPath` that was an object/array
 * in `holder` but is `null`/`undefined` in every one of `sides`, or `undefined`
 * when there is none: with `holder` the baseline, `side` cleared the subtree; with
 * `holder` the current data, it was added. The leaf path itself is never
 * considered an ancestor.
 */
function findUnsetAncestor(
  leafPath: string,
  holder: Record<string, unknown>,
  ...sides: Record<string, unknown>[]
): string | undefined {
  if (!leafPath.includes(".")) return undefined;
  const segs = leafPath.split(".");
  let acc = "";
  // Walk ancestors shallowest-first (`a`, `a.b`, … but NOT the leaf), so a
  // wholesale-cleared outer object is recorded once for every leaf beneath it.
  for (let i = 0; i < segs.length - 1; i++) {
    acc = acc ? `${acc}.${segs[i]}` : segs[i]!;
    const held = getByPath(holder, acc);
    // Object OR array — a subtree of either kind counts as an ancestor.
    if (typeof held !== "object" || held === null) continue;
    if (sides.every((side) => (getByPath(side, acc) ?? null) === null)) return acc;
  }
  return undefined;
}
