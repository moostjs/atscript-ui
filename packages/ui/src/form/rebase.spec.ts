import { describe, expect, it } from "vitest";
import { createFormDef } from "./create-form-def";
import { buildFormDiff } from "./diff";
import { buildFormRebase } from "./rebase";
import { getFormValidator } from "./validate";
import {
  RebaseArrayForm,
  RebaseClearForm,
  RebaseComboForm,
  RebaseDecimalForm,
  RebaseNestedForm,
  RebaseScalarForm,
} from "../__tests__/fixtures/form-rebase.as";
import { CreatedMergeForm } from "../__tests__/fixtures/form-diff.as";

/** Wrap domain data as the form-data container expected by getByPath. */
function wrap<T>(value: T): { value: T } {
  return { value };
}

/** Sorted paths from a change list (order-insensitive assertions). */
function paths(changes: { path: string }[]): string[] {
  return changes.map((c) => c.path).toSorted();
}

// ── Local-only + upstream-only (no conflict) ─────────────────

describe("buildFormRebase — disjoint local + upstream edits", () => {
  it("local edit X + upstream edit sibling Y → both survive", () => {
    const def = createFormDef(RebaseScalarForm);
    const baseline = wrap({ name: "Ada", nick: "A", age: 30 });
    const current = wrap({ name: "Grace", nick: "A", age: 30 }); // local: name
    const upstream = wrap({ name: "Ada", nick: "A", age: 31 }); // upstream: age

    const { next, conflicts, reapplied } = buildFormRebase(def, baseline, current, upstream);

    expect(conflicts).toEqual([]);
    // name = local edit, age = upstream value.
    expect(next.value).toEqual({ name: "Grace", nick: "A", age: 31 });
    // reapplied = diff(next vs upstream) = just the local name edit.
    expect(reapplied).toEqual([{ path: "name", kind: "set", before: "Ada", after: "Grace" }]);
  });

  it("no local edits, upstream changed → adopt upstream, nothing reapplied", () => {
    const def = createFormDef(RebaseScalarForm);
    const baseline = wrap({ name: "Ada", age: 30 });
    const current = wrap({ name: "Ada", age: 30 });
    const upstream = wrap({ name: "Ada", age: 99 });

    const { next, conflicts, reapplied } = buildFormRebase(def, baseline, current, upstream);

    expect(conflicts).toEqual([]);
    expect(next.value).toEqual({ name: "Ada", age: 99 });
    expect(reapplied).toEqual([]);
  });

  it("local-only clear of an optional scalar survives (undefined → deleted key)", () => {
    const def = createFormDef(RebaseScalarForm);
    const baseline = wrap<Record<string, unknown>>({ name: "Ada", age: 30 });
    const current = wrap<Record<string, unknown>>({ name: "Ada" }); // local cleared age
    const upstream = wrap<Record<string, unknown>>({ name: "Bob", age: 30 }); // upstream edited name

    const { next, conflicts, reapplied } = buildFormRebase(def, baseline, current, upstream);

    expect(conflicts).toEqual([]);
    // name = upstream, age cleared by local. Key must be ABSENT, not undefined.
    expect("age" in (next.value as Record<string, unknown>)).toBe(false);
    expect(next.value).toEqual({ name: "Bob" });
    expect(reapplied).toEqual([{ path: "age", kind: "set", before: 30, after: undefined }]);
  });
});

// ── Same-path conflicts ──────────────────────────────────────

describe("buildFormRebase — same-path conflicts", () => {
  it("different value on both sides → conflict; 'ours' keeps local", () => {
    const def = createFormDef(RebaseScalarForm);
    const baseline = wrap({ name: "Ada", age: 30 });
    const current = wrap({ name: "Grace", age: 30 }); // local: name → Grace
    const upstream = wrap({ name: "Bob", age: 30 }); // upstream: name → Bob

    const r = buildFormRebase(def, baseline, current, upstream); // default 'ours'

    expect(r.conflicts).toEqual(["name"]);
    expect(r.next.value).toEqual({ name: "Grace", age: 30 });
    expect(r.reapplied).toEqual([{ path: "name", kind: "set", before: "Bob", after: "Grace" }]);
  });

  it("different value on both sides → conflict; 'theirs' takes upstream", () => {
    const def = createFormDef(RebaseScalarForm);
    const baseline = wrap({ name: "Ada", age: 30 });
    const current = wrap({ name: "Grace", age: 30 });
    const upstream = wrap({ name: "Bob", age: 30 });

    const r = buildFormRebase(def, baseline, current, upstream, { conflict: "theirs" });

    expect(r.conflicts).toEqual(["name"]);
    expect(r.next.value).toEqual({ name: "Bob", age: 30 });
    // next === upstream → clean.
    expect(r.reapplied).toEqual([]);
  });

  it("SAME value on both sides (parallel edit) → NO conflict, drops out clean", () => {
    const def = createFormDef(RebaseScalarForm);
    const baseline = wrap({ name: "Ada", age: 30 });
    // Both local and upstream set name → "Bob".
    const current = wrap({ name: "Bob", age: 30 });
    const upstream = wrap({ name: "Bob", age: 30 });

    const r = buildFormRebase(def, baseline, current, upstream);

    expect(r.conflicts).toEqual([]);
    expect(r.next.value).toEqual({ name: "Bob", age: 30 });
    // next === upstream → no surviving diff.
    expect(r.reapplied).toEqual([]);
  });

  it("both sides cleared the field — local to undefined, upstream to null → NO conflict (since 0.1.176)", () => {
    const def = createFormDef(RebaseScalarForm);
    const baseline = wrap<Record<string, unknown>>({ name: "Ada", nick: "A" });
    const current = wrap<Record<string, unknown>>({ name: "Ada", nick: undefined });
    const upstream = wrap<Record<string, unknown>>({ name: "Ada", nick: null });

    const r = buildFormRebase(def, baseline, current, upstream);

    expect(r.conflicts).toEqual([]);
    expect(r.reapplied).toEqual([]);
  });

  // WHY: the versioned save flow — the decimal input commits "36.00", the re-read row holds "36":
  // one value, so no conflict ('ours' kept "36.00" and the form never read clean).
  it('a decimal saved as "36.00" and re-read as "36" → NO conflict; clean against the new baseline', () => {
    const def = createFormDef(RebaseDecimalForm);
    const baseline = wrap({ price: "35", lines: [{ price: "1" }] });
    const current = wrap({ price: "36.00", lines: [{ price: "2.00" }] });
    const upstream = wrap({ price: "36", lines: [{ price: "2" }] });

    const r = buildFormRebase(def, baseline, current, upstream);

    expect(r.conflicts).toEqual([]);
    expect(r.next.value).toEqual({ price: "36", lines: [{ price: "2" }] });
    expect(r.reapplied).toEqual([]);
    expect(buildFormDiff(def, upstream, r.next).isDirty).toBe(false);

    // A different value on both sides is still a conflict.
    const other = buildFormRebase(
      def,
      baseline,
      wrap({ ...current.value, price: "36.50" }),
      upstream,
    );
    expect(other.conflicts).toEqual(["price"]);
  });
});

// ── Nested-object leaf granularity ───────────────────────────

describe("buildFormRebase — nested object leaf granularity", () => {
  it("local edits one leaf, upstream edits the sibling leaf → BOTH survive", () => {
    const def = createFormDef(RebaseComboForm);
    const baseline = wrap({ name: "Co", profile: { bio: "b0", nick: "n0" } });
    const current = wrap({ name: "Co", profile: { bio: "b1", nick: "n0" } }); // local: bio
    const upstream = wrap({ name: "Co", profile: { bio: "b0", nick: "n1" } }); // upstream: nick

    const r = buildFormRebase(def, baseline, current, upstream);

    expect(r.conflicts).toEqual([]);
    // bio = local, nick = upstream.
    expect(r.next.value).toEqual({ name: "Co", profile: { bio: "b1", nick: "n1" } });
    expect(paths(r.reapplied)).toEqual(["profile.bio"]);
  });

  it("same nested leaf edited differently on both sides → conflict at the leaf path", () => {
    const def = createFormDef(RebaseComboForm);
    const baseline = wrap({ name: "Co", profile: { bio: "b0", nick: "n0" } });
    const current = wrap({ name: "Co", profile: { bio: "local", nick: "n0" } });
    const upstream = wrap({ name: "Co", profile: { bio: "upstream", nick: "n0" } });

    const ours = buildFormRebase(def, baseline, current, upstream);
    expect(ours.conflicts).toEqual(["profile.bio"]);
    expect((ours.next.value as { profile: { bio: string } }).profile.bio).toBe("local");

    const theirs = buildFormRebase(def, baseline, current, upstream, { conflict: "theirs" });
    expect(theirs.conflicts).toEqual(["profile.bio"]);
    expect((theirs.next.value as { profile: { bio: string } }).profile.bio).toBe("upstream");
  });
});

// ── Keyed array (whole-array conflict) ───────────────────────

describe("buildFormRebase — keyed array", () => {
  it("local-only array edit survives when upstream untouched", () => {
    const def = createFormDef(RebaseArrayForm);
    const baseline = wrap({ items: [{ sku: "A", qty: 1 }] });
    const current = wrap({ items: [{ sku: "A", qty: 5 }] }); // local edit
    const upstream = wrap({ items: [{ sku: "A", qty: 1 }] }); // unchanged

    const r = buildFormRebase(def, baseline, current, upstream);

    expect(r.conflicts).toEqual([]);
    expect(r.next.value).toEqual({ items: [{ sku: "A", qty: 5 }] });
    expect(paths(r.reapplied)).toEqual(["items"]);
  });

  it("both sides touch the same array → whole-array conflict, resolved by opts", () => {
    const def = createFormDef(RebaseArrayForm);
    const baseline = wrap({ items: [{ sku: "A", qty: 1 }] });
    const current = wrap({ items: [{ sku: "A", qty: 5 }] }); // local: qty 5
    const upstream = wrap({
      items: [
        { sku: "A", qty: 1 },
        { sku: "B", qty: 2 }, // upstream appended B
      ],
    });

    const ours = buildFormRebase(def, baseline, current, upstream);
    expect(ours.conflicts).toEqual(["items"]);
    // 'ours' → whole local array wins (LOCKED Option A, no per-element merge).
    expect(ours.next.value).toEqual({ items: [{ sku: "A", qty: 5 }] });

    const theirs = buildFormRebase(def, baseline, current, upstream, { conflict: "theirs" });
    expect(theirs.conflicts).toEqual(["items"]);
    expect(theirs.next.value).toEqual({
      items: [
        { sku: "A", qty: 1 },
        { sku: "B", qty: 2 },
      ],
    });
    expect(theirs.reapplied).toEqual([]);
  });

  it("reapplied does not alias next (survives a post-rebase mutation of next)", () => {
    const def = createFormDef(RebaseArrayForm);
    const baseline = wrap({ items: [{ sku: "A", qty: 1 }] });
    const current = wrap({ items: [{ sku: "A", qty: 5 }] }); // local: qty 1 → 5
    const upstream = wrap({ items: [{ sku: "A", qty: 1 }] }); // unchanged

    const r = buildFormRebase(def, baseline, current, upstream);

    // The surviving local edit produces an ARRAY-valued reapplied change.
    const itemsChange = r.reapplied.find((c) => c.path === "items");
    expect(itemsChange?.after).toEqual([{ sku: "A", qty: 5 }]);
    // Snapshot the reapplied `after` BEFORE mutating `next`.
    const snapshot = JSON.parse(JSON.stringify(itemsChange?.after));

    // The caller installs `next` as LIVE form data; a later edit pushes a row.
    (r.next.value as { items: { sku: string; qty: number }[] }).items.push({ sku: "Z", qty: 9 });

    // `reapplied[].after` must be UNCHANGED — it must NOT alias the mutated `next`.
    expect(itemsChange?.after).toEqual(snapshot);
    expect(itemsChange?.after).toEqual([{ sku: "A", qty: 5 }]);
  });
});

// ── Ancestor-clear conflict ──────────────────────────────────

describe("buildFormRebase — ancestor-clear", () => {
  it("upstream nulls a nested object while local edited a leaf under it → conflict at ancestor", () => {
    const def = createFormDef(RebaseNestedForm);
    const baseline = wrap<Record<string, unknown>>({
      name: "Co",
      address: { street: "1 Main", city: "NYC" },
    });
    // local edits a leaf under address.
    const current = wrap<Record<string, unknown>>({
      name: "Co",
      address: { street: "2 Main", city: "NYC" },
    });
    // upstream removed the whole address object.
    const upstream = wrap<Record<string, unknown>>({ name: "Co", address: null });

    // 'ours' → restore the WHOLE local subtree (no partial object).
    const ours = buildFormRebase(def, baseline, current, upstream);
    expect(ours.conflicts).toEqual(["address"]);
    expect(ours.next.value).toEqual({ name: "Co", address: { street: "2 Main", city: "NYC" } });

    // 'theirs' → keep upstream's null.
    const theirs = buildFormRebase(def, baseline, current, upstream, { conflict: "theirs" });
    expect(theirs.conflicts).toEqual(["address"]);
    expect(theirs.next.value).toEqual({ name: "Co", address: null });
    expect(theirs.reapplied).toEqual([]);
  });

  it("dedupes the ancestor when multiple leaves under a cleared object were edited", () => {
    const def = createFormDef(RebaseNestedForm);
    const baseline = wrap<Record<string, unknown>>({
      name: "Co",
      address: { street: "1 Main", city: "NYC" },
    });
    // local edited BOTH leaves under address.
    const current = wrap<Record<string, unknown>>({
      name: "Co",
      address: { street: "2 Main", city: "Boston" },
    });
    const upstream = wrap<Record<string, unknown>>({ name: "Co", address: null });

    const r = buildFormRebase(def, baseline, current, upstream);
    // Ancestor recorded ONCE despite two edited leaves.
    expect(r.conflicts).toEqual(["address"]);
    expect(r.next.value).toEqual({ name: "Co", address: { street: "2 Main", city: "Boston" } });
  });
});

// ── Local clear of an object ─────────────────────────────────

describe("buildFormRebase — an object the user removed", () => {
  const def = createFormDef(RebaseClearForm, { mode: "edit" });
  const site = { street: "1 Main", zip: null, tags: ["a"], geo: { lat: 1, lng: null } };
  const box = { width: 3, note: null };
  const row = () => ({ name: "Co", site, box, codes: ["x"] });
  const rebase = (
    local: Record<string, unknown>,
    upstream: Record<string, unknown>,
    conflict: "ours" | "theirs" = "ours",
  ) =>
    buildFormRebase(
      def,
      wrap(row()),
      wrap({ ...row(), ...local }),
      wrap({ ...row(), ...upstream }),
      { conflict },
    );

  // WHY: the clear was replayed leaf by leaf, so the unset leaves stayed (`site: { zip: null }`)
  // and the form was invalid, or saved an object of nulls.
  it.each(["ours", "theirs"] as const)(
    "an unrelated upstream edit → the whole object stays removed, no conflict (%s)",
    (conflict) => {
      const r = rebase({ site: undefined }, { name: "New" }, conflict);
      expect(r.conflicts).toEqual([]);
      expect(r.next.value).toStrictEqual({ name: "New", box, codes: ["x"] });
      expect(r.reapplied).toEqual([{ path: "site", kind: "set", before: site, after: undefined }]);
      expect(getFormValidator(def)({ data: r.next.value as Record<string, unknown> })).toEqual({});
    },
  );

  it.each([
    ["a leaf", { ...site, street: "2 Main" }],
    ["an array", { ...site, tags: ["a", "b"] }],
    ["an object two levels down", { ...site, geo: { lat: 9, lng: null } }],
    ["the removal of an inner object", { ...site, geo: null }],
  ])("upstream changed %s inside it → one conflict at the object", (_name, changed) => {
    const ours = rebase({ site: undefined }, { site: changed });
    expect(ours.conflicts).toEqual(["site"]);
    expect(ours.next.value).toStrictEqual({ name: "Co", box, codes: ["x"] });
    expect(buildFormDiff(def, wrap({ ...row(), site: changed }), ours.next).patch).toEqual({
      site: null,
    });

    const theirs = rebase({ site: undefined }, { site: changed }, "theirs");
    expect(theirs.conflicts).toEqual(["site"]);
    expect(theirs.next.value).toEqual({ ...row(), site: changed });
    expect(theirs.reapplied).toEqual([]);
  });

  it("an inner object removed, a sibling leaf edited upstream → both survive", () => {
    const r = rebase({ site: { ...site, geo: undefined } }, { site: { ...site, street: "2" } });
    expect(r.conflicts).toEqual([]);
    expect(r.next.value).toStrictEqual({
      ...row(),
      site: { street: "2", zip: null, tags: ["a"] },
    });
  });

  it("an inner object removed, the outer one removed upstream → conflict at the outer one", () => {
    const local = { site: { ...site, geo: undefined } };
    const ours = rebase(local, { site: null });
    expect(ours.conflicts).toEqual(["site"]);
    expect(ours.next.value).toEqual({ ...row(), ...local });
    expect(rebase(local, { site: null }, "theirs").next.value).toEqual({ ...row(), site: null });
  });

  it("removed on both sides → no conflict", () => {
    const r = rebase({ site: undefined }, { site: null });
    expect(r.conflicts).toEqual([]);
    expect(r.reapplied).toEqual([]);
  });

  it("an object rendered inline follows the same rule", () => {
    const kept = rebase({ box: null }, { name: "New" });
    expect(kept.conflicts).toEqual([]);
    expect(kept.next.value).toEqual({ ...row(), name: "New", box: null });

    const ours = rebase({ box: null }, { box: { width: 4, note: "n" } });
    expect(ours.conflicts).toEqual(["box"]);
    expect(ours.next.value).toEqual({ ...row(), box: null });
    const theirs = rebase({ box: null }, { box: { width: 4, note: "n" } }, "theirs");
    expect(theirs.conflicts).toEqual(["box"]);
    expect(theirs.next.value).toEqual({ ...row(), box: { width: 4, note: "n" } });

    expect(rebase({ box: null }, { box: null }).conflicts).toEqual([]);
  });

  it("an array removed → kept removed; a conflict only when upstream changed it", () => {
    const kept = rebase({ codes: undefined }, { name: "New" });
    expect(kept.conflicts).toEqual([]);
    expect(kept.next.value).toEqual({ name: "New", site, box });

    const ours = rebase({ codes: undefined }, { codes: ["x", "y"] });
    expect(ours.conflicts).toEqual(["codes"]);
    expect(ours.next.value).toEqual({ name: "Co", site, box });
    const theirs = rebase({ codes: undefined }, { codes: ["x", "y"] }, "theirs");
    expect(theirs.next.value).toEqual({ ...row(), codes: ["x", "y"] });
  });
});

// ── Local creation of an object ──────────────────────────────

describe("buildFormRebase — an object the user added", () => {
  const def = createFormDef(CreatedMergeForm, { mode: "edit" });
  const added = { street: "Main", note: "" };
  const stored = { street: "Main", note: "n", tags: ["a"] };

  // WHY: only the leaves listed as changed were replayed, and `""` over unset is no change: the
  // required `note` was lost and the form turned invalid.
  it.each([
    ["a field of its own", { profile: null }, { profile: added }],
    ["rendered inline", { box: null }, { box: added }],
    ["inside a stored one", { profile: stored }, { profile: { ...stored, home: added } }],
  ])("%s → kept whole, its empty required text included", (_name, base, edit) => {
    const baseline = wrap({ name: "Co", ...base });
    const current = wrap({ name: "Co", ...edit });
    for (const conflict of ["ours", "theirs"] as const) {
      const r = buildFormRebase(def, baseline, current, wrap({ name: "New", ...base }), {
        conflict,
      });
      expect(r.conflicts).toEqual([]);
      expect(r.next.value).toStrictEqual({ name: "New", ...edit });
      expect(getFormValidator(def)({ data: r.next.value as Record<string, unknown> })).toEqual({});
    }
  });

  // WHY: only the shallowest added object was looked at, so one inside an object upstream added too
  // was replayed by its leaves and lost its empty required text.
  it("inside an object both sides added → the inner one, which upstream lacks, whole", () => {
    const theirs = { street: "Side", note: "t" };
    const r = buildFormRebase(
      def,
      wrap({ name: "Co", profile: null }),
      wrap({ name: "Co", profile: { ...theirs, home: added } }),
      wrap({ name: "Co", profile: theirs }),
    );
    expect(r.conflicts).toEqual([]);
    expect(r.next.value).toEqual({ name: "Co", profile: { ...theirs, home: added } });
  });

  it("added on both sides → merged by leaf, as before", () => {
    const r = buildFormRebase(
      def,
      wrap({ name: "Co", box: null }),
      wrap({ name: "Co", box: added }),
      wrap({ name: "Co", box: { street: "Side", note: "theirs" } }),
    );
    expect(r.conflicts).toEqual(["box.street"]);
    expect(r.next.value).toEqual({ name: "Co", box: { street: "Main", note: "theirs" } });
  });
});

// ── Inputs are never mutated ─────────────────────────────────

describe("buildFormRebase — input isolation", () => {
  it("does not mutate baseline / current / upstream containers", () => {
    const def = createFormDef(RebaseScalarForm);
    const baseline = wrap({ name: "Ada", age: 30 });
    const current = wrap({ name: "Grace", age: 30 });
    const upstream = wrap({ name: "Ada", age: 31 });

    const r = buildFormRebase(def, baseline, current, upstream);
    (r.next.value as { name: string }).name = "MUTATED";

    expect(baseline.value).toEqual({ name: "Ada", age: 30 });
    expect(current.value).toEqual({ name: "Grace", age: 30 });
    expect(upstream.value).toEqual({ name: "Ada", age: 31 });
  });

  it("next does not alias current for an array-valued reapply (deep-cloned)", () => {
    const def = createFormDef(RebaseArrayForm);
    const baseline = wrap({ items: [{ sku: "A", qty: 1 }] });
    // Local-only edit produces an ARRAY-valued reapplied change (kind:'array').
    const current = wrap({ items: [{ sku: "A", qty: 5 }] });
    const upstream = wrap({ items: [{ sku: "A", qty: 1 }] }); // untouched upstream

    const r = buildFormRebase(def, baseline, current, upstream);
    expect(r.next.value).toEqual({ items: [{ sku: "A", qty: 5 }] });

    // The reapplied array node must NOT be the same reference as current's node.
    const nextItems = (r.next.value as { items: unknown[] }).items;
    const currentItems = (current.value as { items: unknown[] }).items;
    expect(nextItems).not.toBe(currentItems);

    // Mutating current AFTER the call must not retroactively change next.
    (current.value as { items: { sku: string; qty: number }[] }).items.push({ sku: "Z", qty: 9 });
    expect(r.next.value).toEqual({ items: [{ sku: "A", qty: 5 }] });
  });
});
