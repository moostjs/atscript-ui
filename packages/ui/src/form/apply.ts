import type { FormDef } from "./types";
import type { FormFieldChange } from "./diff";
import { getByPath, setByPath } from "./path-utils";
import { mergeRows, relatedListAt, writeChange } from "./rebase";

// ── Apply a change list onto form data ───────────────────────

/**
 * Applies a {@link FormFieldChange} list onto a WRAPPED form-data container
 * (`{ value: domainData }`), mutating it in place and returning the same
 * reference. The inverse direction of {@link buildFormDiff}: where the diff
 * READS `(baseline, current)` into changes, this WRITES changes onto data.
 *
 * IMPORTANT: pass a CLONE, never the live fetched row — every write mutates
 * `data` directly. Callers that need the original intact should
 * `deepClone(data)` first (see {@link deepClone}).
 *
 * Per-change semantics (the single place the apply rules live, so
 * {@link buildFormRebase} stays consistent):
 *
 * - `kind: 'set'`:
 *   - `change.after === undefined` → DELETE the own key at `change.path` (walk
 *     to parent, `delete`). A cleared field reads as ABSENT, not as a present
 *     `undefined` own-key, so the data holds the same keys as data that never
 *     had the field. `setByPath(…, undefined)` leaves an own key behind, so we
 *     use {@link deleteByPath} instead.
 *   - otherwise → `setByPath(data, change.path, change.after)`.
 * - `kind: 'array'`: whole-array set via `setByPath(data, change.path,
 *   change.after)` (LOCKED Option A — no per-element merge; the diff already
 *   carried the full after-array).
 * - a list of related rows (`@db.rel.from` / `.via`), when `data` has its rows:
 *   only what `change` did between `before` and `after` — the rows added, changed
 *   and removed, by the primary key of their table. Rows `before` does not know of
 *   stay: it may have been read without them.
 */
export function applyFormChanges(
  def: FormDef,
  data: Record<string, unknown>,
  changes: FormFieldChange[],
): Record<string, unknown> {
  for (const change of changes) {
    const list = relatedListAt(def, change.path);
    if (list) {
      const rows = getByPath(data, change.path);
      const merged = mergeRows(list, change.before, change.after, rows, "ours");
      setByPath(data, change.path, merged.rows);
    } else {
      writeChange(data, change);
    }
  }
  return data;
}
