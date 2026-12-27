import type { ColumnDef, PaginationControl, SortControl, UiT } from "@atscript/ui";
import type { FilterExpr } from "@uniqu/core";
import {
  type AspectMask,
  type AsPresetEntryRow,
  type ColumnWidthsMap,
  type FieldFilters,
  type KnownFields,
  type PresetAspect,
  type PresetCapabilities,
  type PresetSnapshot,
  type SystemPreset,
  type TableCharts,
  type TableGrouping,
  STANDARD_PRESET_ID,
  aspectsOf,
  canonicalPresetSnapshot,
  compactFieldFilters,
  fromWireSnapshot,
  isDirtyAgainst,
  isSystemPresetId,
  prunePresetSnapshot,
  resolveSystemPresets,
  restoreDroppedEntries,
} from "@atscript/ui-table";
import {
  type ComputedRef,
  type EffectScope,
  type Ref,
  type ShallowRef,
  computed,
  effectScope,
  nextTick,
  ref,
  shallowRef,
  watch,
  type Unit,
} from "../reactivity";

import type { DroppedFieldsReport } from "./types";
import type { UseLocalDraftReturn } from "./local-draft";
import { takesCharts, type UsePresetsReturn } from "./presets";

export const DEFAULT_AVAILABLE_ASPECTS: PresetAspect[] = [
  "columns",
  "filters",
  "filterOps",
  "sorters",
];

/** The aspects of a table whose app lists none. */
export const defaultAspects = (hasGrouping: boolean): PresetAspect[] =>
  hasGrouping ? [...DEFAULT_AVAILABLE_ASPECTS, "grouping", "charts"] : DEFAULT_AVAILABLE_ASPECTS;

/**
 * Default `columnNames` for a system preset that doesn't specify them — every
 * column in the table definition. `@ui.table.exclude` fields never become
 * columns (they stay fetchable for `selectWith` but never enter `allColumns`),
 * so there's nothing to filter out here. Shared by `apply` (no-explicit-
 * columnNames fallback) and `expandDefault` so the two paths can't drift apart.
 */
function defaultColumnPaths(o: CreatePresetStateOptions): string[] {
  return o.allColumns.value.map((c) => c.path);
}

export interface CreatePresetStateOptions {
  // State refs to read/write.
  columnNames: ShallowRef<string[]>;
  columnWidths: Ref<ColumnWidthsMap>;
  filterFields: ShallowRef<string[]>;
  filters: ShallowRef<FieldFilters>;
  /**
   * Residual filter conditions. Not a preset aspect — never captured — but a
   * preset that owns `filterOps` defines the whole filter population, so
   * applying it clears them, and they keep the view dirty.
   */
  residualFilters?: ShallowRef<FilterExpr[]>;
  sorters: ShallowRef<SortControl[]>;
  pagination: Ref<PaginationControl>;
  /** The groups and totals; `null`, or no ref: the table has none. */
  grouping?: Ref<TableGrouping | null>;
  /** The grouping the app started the table with: that of a system preset which names none. */
  initialGrouping?: () => TableGrouping | undefined;
  /** What the user has chosen in the charts with a `name`. */
  charts?: Ref<TableCharts>;
  /** A chart with a `name` is on the page. */
  hasCharts?: () => boolean;
  allColumns: ShallowRef<ColumnDef[]>;

  /** Optional presets composable. When null, the surface no-ops. */
  presetsHandle?: UsePresetsReturn | null;
  /** Optional local-draft composable. When null, draft persistence no-ops. */
  draftHandle?: UseLocalDraftReturn | null;

  /** App-level aspect availability. Default: `defaultAspects(false)`. */
  availableAspects?: PresetAspect[];

  /**
   * Aspects a SYSTEM preset owns. Intersected with `availableAspects`;
   * defaults to all of them (unchanged behaviour). Narrow it — e.g. to
   * `['filterOps']` — when system presets are filter-only views that must
   * not reset the user's columns, displayed filters, sorters or page size.
   * User and public presets keep owning whatever their snapshot claims.
   */
  systemAspects?: PresetAspect[];

  /** Static fallback for system presets when `presetsHandle` is null. */
  fallbackSystemPresets?: SystemPreset[];
  /** The table's UI texts (the default "Standard" preset's label). */
  t?: UiT;

  /** Whether localStorage drafts should be hydrated + persisted on bootstrap. */
  persistDrafts?: boolean;

  /**
   * Field paths the table can use; `null` until the table definition loads.
   * Bootstrap waits for it, and every applied snapshot is pruned against it
   * (a preset written by a role that sees more fields must not break this
   * one). Omitted → nothing is pruned.
   */
  knownFields?: ComputedRef<KnownFields | null>;
  /** Receives the report of each apply that dropped something. */
  onFieldsDropped?: (report: DroppedFieldsReport) => void;
}

/** Public preset surface — what consumers see on `state.preset`. */
export interface PresetStateSlice {
  presets: ShallowRef<AsPresetEntryRow[]>;
  /** Lookup table for stored presets — O(1) by id. */
  presetsById: ComputedRef<Map<string, AsPresetEntryRow>>;
  userConf: ShallowRef<AsPresetEntryRow | null>;
  /** The favourite preset ids (`userConf.favPresetIds`). */
  favoriteIds: ComputedRef<ReadonlySet<string>>;
  /** The preset id pinned as default (`userConf.defaultPresetId`) as stored, or `null`. */
  defaultId: ComputedRef<string | null>;
  capabilities: Ref<PresetCapabilities | null>;
  systemPresets: ComputedRef<SystemPreset[]>;
  /** Lookup table for system presets — O(1) by id. */
  systemPresetsById: ComputedRef<Map<string, SystemPreset>>;
  availableAspects: PresetAspect[];
  /** Aspects a system preset owns. Subset of `availableAspects`. */
  systemAspects: PresetAspect[];
  /**
   * Aspects the preset `id` owns — the ones applying it may write. System
   * → `systemAspects`, stored → what its snapshot claims, `null` (or an
   * unknown id) → `availableAspects`.
   */
  ownedAspects: (id: string | null) => PresetAspect[];
  available: ComputedRef<boolean>;
  activeId: Ref<string | null>;
  /**
   * Snapshot of the active preset (system presets are aspect-expanded),
   * pruned of fields this table cannot use — what applying it wrote — and
   * canonical (`canonicalPresetSnapshot`).
   */
  activeSnapshot: ComputedRef<PresetSnapshot>;
  /** What the active preset names that this caller cannot use, or null. */
  droppedFields: ComputedRef<DroppedFieldsReport | null>;
  isDirty: ComputedRef<boolean>;
  canSaveActive: ComputedRef<boolean>;
  currentUser: ComputedRef<string | null>;
  /** Owned-by-current-user predicate. Returns false for system + missing rows. */
  isOwned: (id: string) => boolean;
  dialogOpen: Ref<boolean>;
  /**
   * `true` once preset bootstrap has applied the default, or always when the
   * feature isn't configured. Consumers (URL-query bridge) wait on this so
   * preset baseline is written first and URL overlays cleanly on top.
   */
  ready: ComputedRef<boolean>;

  captureSnapshot: (mask?: AspectMask) => PresetSnapshot;
  apply: (idOrSnapshot: string | PresetSnapshot) => void;
  resetActive: () => void;
  clearLocalDraft: () => void;
  /**
   * Resolve the default preset id for bootstrap: pinned `userConf.defaultPresetId`
   * if it still references a known preset, else `STANDARD_PRESET_ID`.
   */
  resolveDefaultId: () => string;

  saveActive: () => Promise<void>;
  saveAs: (label: string, opts?: { aspects?: AspectMask; public?: boolean }) => Promise<string>;
  rename: (id: string, label: string) => Promise<void>;
  remove: (id: string) => Promise<void>;
  togglePublic: (id: string) => Promise<void>;
  setDefault: (id: string | null) => Promise<void>;
  toggleFav: (id: string) => Promise<void>;
  setFavorites: (ids: string[]) => Promise<void>;
  /**
   * Run `fn` with the trailing reload of every mutator deferred until `fn`
   * resolves; one coalesced reload fires at the end. Collapses N round-trips
   * into 1 for batched flows like the manage dialog's "Save". When the
   * preset feature is off, `fn` runs directly.
   */
  batch: <T>(fn: () => Promise<T>) => Promise<T>;
  /**
   * Error from the most recent mutator call, or null — the SINGLE channel
   * for preset write failures. Cleared when an outermost mutator starts, so
   * a `batch()` of writes is one user action: an early failure inside it
   * survives later successful writes, and the LAST failure wins. Mutators
   * also rethrow, so callers can react per call; this ref is for UI that
   * just renders "what went wrong".
   */
  lastError: Ref<Error | null>;
}

/** Internal handle for `createTableState` — holds the gate ref the bootstrap watcher reads. */
export interface PresetStateInternals extends Unit {
  /** Bootstrap gate. False until `start()` resolves the default preset, true thereafter. */
  gate: Ref<boolean>;
  /**
   * The bootstrap, once — a later start only persists the draft again. Waits
   * until `presetsHandle.loading` settles AND
   * `knownFields` is available (the table definition loaded), then applies
   * the resolved default preset (overlaying the localStorage draft
   * when `persistDrafts` is on) pruned, then flips `gate` true on the next tick so
   * the bootstrap watcher in `createTableState` fires its single composed
   * `query()`. No-op when `presetsHandle` is null (gate is treated as open
   * by the bootstrap watcher in that branch).
   */
  start: () => () => void;
}

/**
 * Slice that turns `usePresets` + `useLocalDraft` into the table-state
 * surface declared on `ReactiveTableState`. Pure mutation: writes to the
 * model arrays but never calls `query()` — the root watcher reacts.
 */
export function createPresetState(opts: CreatePresetStateOptions): {
  slice: PresetStateSlice;
  internals: PresetStateInternals;
} {
  const availableAspects = opts.availableAspects ?? DEFAULT_AVAILABLE_ASPECTS;
  const availableSet = new Set<PresetAspect>(availableAspects);
  // System presets own their own aspect set — never wider than what the app
  // makes available. Default: everything.
  const systemAspects = opts.systemAspects
    ? availableAspects.filter((a) => opts.systemAspects!.includes(a))
    : availableAspects;

  const lastError = ref<Error | null>(null);
  // Not public: only the OUTERMOST frame clears `lastError`. `batch()` is a
  // frame too, so a failure early in a batch is not wiped by a later write
  // in the same batch — the last failure of the batch is what remains.
  let trackDepth = 0;

  /**
   * Every public mutator runs through here: it is the one place a preset
   * write failure is recorded. Clears `lastError` on the outermost entry,
   * records the failure and RETHROWS so the caller can react too.
   */
  async function track<T>(fn: () => Promise<T>): Promise<T> {
    if (trackDepth === 0) lastError.value = null;
    trackDepth++;
    try {
      return await fn();
    } catch (err) {
      lastError.value = err instanceof Error ? err : new Error(String(err));
      throw err;
    } finally {
      trackDepth--;
    }
  }

  const dialogOpen = ref(false);
  const gate = ref(false);
  // No `presetsHandle` → bootstrap is a no-op, gate never flips, so surface
  // `ready=true` to keep URL-bridge consumers from deadlocking.
  const ready = computed(() => (opts.presetsHandle ? gate.value : true));

  // Inert handle when the feature isn't wired keeps the slice reading from
  // one source — no `?? fallback` aliasing for every state field.
  const handle: UsePresetsReturn =
    opts.presetsHandle ?? createInertHandle(opts.fallbackSystemPresets, opts.t);
  const {
    presets,
    presetsById,
    userConf,
    favoriteIds,
    defaultId,
    capabilities,
    systemPresets,
    systemPresetsById,
    available,
    currentUser,
    activePresetId: activeId,
  } = handle;

  const canSaveActive = computed(() => {
    const id = activeId.value;
    if (!id || isSystemPresetId(id)) return false;
    return opts.presetsHandle ? opts.presetsHandle.isOwned(id) : false;
  });

  // Per-aspect handler table. Each aspect owns three operations against the
  // state refs in `opts`: `capture` (read state → snapshot fragment), `apply`
  // (write fragment → state, with `isSystem` triggering reset-to-default
  // semantics), and `expandDefault` (factory fallback for system-preset
  // expansion). Adding a new aspect = adding one entry here; the loops below
  // pick it up. `itemsPerPage` is intentionally absent from `expandDefault`
  // because system snapshots don't carry it (page is reset in `apply()` after
  // the loop instead).
  type AspectHandler = {
    capture(o: CreatePresetStateOptions): unknown;
    apply(o: CreatePresetStateOptions, value: unknown, isSystem: boolean): void;
    expandDefault?: (o: CreatePresetStateOptions) => unknown;
  };

  /**
   * What is chosen in charts belongs to a preset only on a page with such a chart, and only when the
   * server stores it. Without that the choice is in the address alone, and changes no preset.
   */
  const hasCharts = computed(() => !!opts.hasCharts?.() && takesCharts(capabilities.value));
  const shownOf = (aspects: PresetAspect[]) =>
    computed(() => (hasCharts.value ? aspects : aspects.filter((aspect) => aspect !== "charts")));
  const shownAspects = shownOf(availableAspects);
  const shownSystemAspects = shownOf(systemAspects);

  const ASPECT_HANDLERS: Record<PresetAspect, AspectHandler> = {
    columns: {
      capture(o) {
        const overrides: Record<string, string> = {};
        for (const col of o.allColumns.value) {
          const entry = o.columnWidths.value[col.path];
          if (entry && entry.w !== entry.d) overrides[col.path] = entry.w;
        }
        const columns: NonNullable<PresetSnapshot["columns"]> = {
          columnNames: [...o.columnNames.value],
        };
        if (Object.keys(overrides).length > 0) columns.columnWidths = overrides;
        return columns;
      },
      apply(o, value, isSystem) {
        if (!value && !isSystem) return;
        const cols = value as PresetSnapshot["columns"];
        // System preset with no explicit columnNames falls back to the same
        // all-columns set used by `expandDefault`. `@ui.table.exclude` fields
        // are not columns at all, so there's nothing to filter out here.
        const columnNames = cols?.columnNames ?? defaultColumnPaths(o);
        const columnWidths = cols?.columnWidths;
        o.columnNames.value = [...columnNames];
        // Reset existing widths to defaults, then apply overrides.
        const next: ColumnWidthsMap = {};
        for (const [path, entry] of Object.entries(o.columnWidths.value)) {
          next[path] = { w: entry.d, d: entry.d };
        }
        if (columnWidths) {
          for (const [path, w] of Object.entries(columnWidths)) {
            const existing = next[path];
            if (existing) next[path] = { w, d: existing.d };
          }
        }
        o.columnWidths.value = next;
      },
      expandDefault(o) {
        return { columnNames: defaultColumnPaths(o) };
      },
    },
    filters: {
      capture: (o) => [...o.filterFields.value],
      apply(o, value, isSystem) {
        if (!value && !isSystem) return;
        o.filterFields.value = value ? [...(value as string[])] : [];
      },
      expandDefault: () => [],
    },
    filterOps: {
      capture(o) {
        const dict: FieldFilters = {};
        for (const [field, conditions] of Object.entries(o.filters.value)) {
          dict[field] = conditions;
        }
        return dict;
      },
      apply(o, value, isSystem) {
        if (!value && !isSystem) return;
        // Written in the shape table state holds: a field with nothing filled
        // has no entry (`setFieldFilter` removes it too).
        o.filters.value = value ? { ...compactFieldFilters(value as FieldFilters) } : {};
        // The preset's filters are the whole population: residual conditions
        // (which a preset cannot store) go with the filters they refined.
        if (o.residualFilters?.value.length) o.residualFilters.value = [];
      },
      expandDefault: () => ({}),
    },
    sorters: {
      capture: (o) => [...o.sorters.value],
      apply(o, value, isSystem) {
        if (!value && !isSystem) return;
        o.sorters.value = value ? [...(value as SortControl[])] : [];
      },
      expandDefault: () => [],
    },
    itemsPerPage: {
      capture: (o) => o.pagination.value.itemsPerPage,
      apply(o, value) {
        if (value === undefined) return;
        o.pagination.value = { page: 1, itemsPerPage: value as number };
      },
    },
    // A table without a grouping leaves the one of a preset alone.
    grouping: {
      capture: (o) => o.grouping?.value ?? undefined,
      apply(o, value, isSystem) {
        const next = value ?? (isSystem ? o.initialGrouping?.() : undefined);
        if (o.grouping?.value && next) o.grouping.value = next as TableGrouping;
      },
      expandDefault: (o) => o.initialGrouping?.(),
    },
    charts: {
      capture: (o) => (hasCharts.value ? { ...o.charts?.value } : undefined),
      // Also of a preset that came before the server has said what it stores.
      apply(o, value, isSystem) {
        if (o.charts && (value || isSystem)) o.charts.value = { ...(value as TableCharts) };
      },
      expandDefault: () => ({}),
    },
  };

  function maskAllows(aspect: PresetAspect, mask?: AspectMask): boolean {
    if (!availableSet.has(aspect)) return false;
    if (!mask) return true;
    return mask[aspect] === true;
  }

  /**
   * Aspects the preset `id` OWNS, i.e. the ones applying it may write:
   * a system preset owns `systemAspects`, a stored preset owns what its
   * snapshot claims, and "no preset" (a raw snapshot, or an id with no row)
   * owns everything available. The one answer every aspect-scoped surface
   * asks for — apply, system-snapshot expansion, the picker badges and
   * Save-as mask, the manage dialog rows.
   */
  function ownedAspects(id: string | null): PresetAspect[] {
    if (!id) return availableAspects;
    if (isSystemPresetId(id)) return systemAspects;
    const row = presetsById.value.get(id);
    return row ? aspectsOf(row, availableAspects) : availableAspects;
  }

  function captureSnapshot(mask?: AspectMask): PresetSnapshot {
    const out: PresetSnapshot = {};
    for (const aspect of availableAspects) {
      if (!maskAllows(aspect, mask)) continue;
      const value = ASPECT_HANDLERS[aspect].capture(opts);
      if (value !== undefined) (out as Record<string, unknown>)[aspect] = value;
    }
    return out;
  }

  function resolveSnapshot(idOrSnapshot: string | PresetSnapshot): {
    snapshot: PresetSnapshot;
    nextActiveId: string | null;
  } {
    if (typeof idOrSnapshot !== "string") {
      return { snapshot: idOrSnapshot, nextActiveId: activeId.value };
    }
    const id = idOrSnapshot;
    if (isSystemPresetId(id)) {
      const sp = systemPresetsById.value.get(id);
      if (sp) return { snapshot: sp.content, nextActiveId: id };
      // Stale system id → fall back to Standard.
      const std = systemPresetsById.value.get(STANDARD_PRESET_ID);
      return { snapshot: std?.content ?? {}, nextActiveId: STANDARD_PRESET_ID };
    }
    const row = presetsById.value.get(id);
    if (!row) return { snapshot: {}, nextActiveId: null };
    const data = row.data as { content?: unknown } | null;
    const wire = data?.content;
    const snapshot = wire ? fromWireSnapshot(wire as Parameters<typeof fromWireSnapshot>[0]) : {};
    return { snapshot, nextActiveId: id };
  }

  /**
   * The one write-side prune: drop what names a field this table cannot use,
   * and report it. A no-op before the table definition loads — bootstrap
   * waits for it, and the query gate covers any other early writer.
   */
  function pruneForApply(snapshot: PresetSnapshot, presetId: string | null): PresetSnapshot {
    const known = opts.knownFields?.value;
    if (!known) return snapshot;
    const { snapshot: pruned, dropped } = prunePresetSnapshot(snapshot, known);
    if (dropped) {
      opts.onFieldsDropped?.({ ...dropped, source: "preset", presetId: presetId ?? undefined });
    }
    return pruned;
  }

  function apply(idOrSnapshot: string | PresetSnapshot): void {
    const { snapshot: resolved, nextActiveId } = resolveSnapshot(idOrSnapshot);
    const snapshot = pruneForApply(resolved, nextActiveId);
    // System presets treat missing aspects as "factory default" (claim
    // everything in `availableAspects`); stored presets keep dict-form
    // opt-in so a column-only preset doesn't wipe filters on apply.
    const isSystem =
      typeof idOrSnapshot === "string" && nextActiveId !== null && isSystemPresetId(nextActiveId);

    // Each preset writes only the aspects it owns; everything else (the
    // user's columns, displayed filters, sorters, page size) is left alone.
    for (const aspect of ownedAspects(nextActiveId)) {
      const value = (snapshot as Record<string, unknown>)[aspect];
      ASPECT_HANDLERS[aspect].apply(opts, value, isSystem);
    }

    // `itemsPerPage` is the only aspect that doesn't reset on system apply;
    // when the snapshot doesn't pin it, still reset the page to 1 since the
    // data composition may have shifted.
    if (snapshot.itemsPerPage === undefined) {
      const current = opts.pagination.value;
      if (current.page !== 1) opts.pagination.value = { ...current, page: 1 };
    }

    if (typeof idOrSnapshot === "string") {
      activeId.value = nextActiveId;
    }
  }

  function resetActive(): void {
    const id = activeId.value;
    if (!id) return;
    apply(id);
  }

  function clearLocalDraft(): void {
    opts.draftHandle?.clear();
  }

  /**
   * Fill missing aspects with factory defaults so a system preset's snapshot
   * "claims all aspects in `availableAspects`" per spec §3.7. Stored presets
   * keep dict-form opt-in (untouched).
   */
  function expandSystemSnapshot(snapshot: PresetSnapshot, id: string): PresetSnapshot {
    const out: PresetSnapshot = {};
    const owned = ownedAspects(id);
    const ownedSet = new Set<PresetAspect>(owned);
    // Aspects the preset does not own are dropped, not defaulted: they are
    // not its to own, so they must not enter the dirty baseline either.
    for (const [key, value] of Object.entries(snapshot)) {
      if (ownedSet.has(key as PresetAspect)) {
        (out as Record<string, unknown>)[key] = value;
      }
    }
    for (const aspect of owned) {
      const handler = ASPECT_HANDLERS[aspect];
      if (!handler.expandDefault) continue;
      if ((out as Record<string, unknown>)[aspect] !== undefined) continue;
      const value = handler.expandDefault(opts);
      if (value !== undefined) (out as Record<string, unknown>)[aspect] = value;
    }
    return out;
  }

  /** The active preset's snapshot as stored — the base `saveActive` merges back into. */
  const storedActiveSnapshot = computed<PresetSnapshot>(() => {
    const id = activeId.value;
    if (!id) return {};
    if (isSystemPresetId(id)) {
      const sp = systemPresetsById.value.get(id);
      return expandSystemSnapshot(sp?.content ?? {}, id);
    }
    const row = presetsById.value.get(id);
    if (!row) return {};
    const data = row.data as { content?: unknown } | null;
    const wire = data?.content;
    return wire ? fromWireSnapshot(wire as Parameters<typeof fromWireSnapshot>[0]) : {};
  });

  // Each column's default width, read from the `d` of its width entry. A
  // resize replaces the width map, so this re-runs, but it hands back the
  // previous object while every default is unchanged — `activeSnapshot`
  // only recomputes when a default really moves.
  const defaultWidths = computed<Record<string, string>>((prev) => {
    const next: Record<string, string> = {};
    for (const [path, entry] of Object.entries(opts.columnWidths.value)) next[path] = entry.d;
    return prev && shallowEqual(prev, next) ? prev : next;
  });

  // Pruned like every apply, so a preset applied without its hidden fields
  // is not dirty for lacking them. Comparison only — the row is untouched.
  const prunedActive = computed(() => {
    const known = opts.knownFields?.value;
    const stored = storedActiveSnapshot.value;
    return known ? prunePresetSnapshot(stored, known) : { snapshot: stored, dropped: null };
  });
  // Canonical — spelled the way capture spells the state applying it
  // produces — so a width equal to the column default or a field with nothing
  // filled is not a difference.
  const activeSnapshot = computed<PresetSnapshot>(() =>
    canonicalPresetSnapshot(prunedActive.value.snapshot, defaultWidths.value),
  );
  /** Without what {@link captureSnapshot} cannot say here. */
  const comparedSnapshot = computed<PresetSnapshot>(() => {
    if (hasCharts.value || !activeSnapshot.value.charts) return activeSnapshot.value;
    const { charts: _, ...others } = activeSnapshot.value;
    return others;
  });
  const droppedFields = computed<DroppedFieldsReport | null>(() => {
    const dropped = prunedActive.value.dropped;
    const presetId = activeId.value;
    return dropped && presetId ? { ...dropped, source: "preset", presetId } : null;
  });

  // A residual condition is never saved, so while one is active the view
  // differs from any preset that owns the applied filters.
  const isDirty = computed(
    () =>
      isDirtyAgainst(comparedSnapshot.value, captureSnapshot()) ||
      (activeSnapshot.value.filterOps !== undefined && !!opts.residualFilters?.value.length),
  );

  function requirePresets(): UsePresetsReturn {
    if (!opts.presetsHandle) {
      throw new Error("[atscript-ui] presets feature not configured (preset.url missing)");
    }
    return opts.presetsHandle;
  }

  function saveActive(): Promise<void> {
    return track(async () => {
      const handle = requirePresets();
      const id = activeId.value;
      if (!id) throw new Error("[atscript-ui] saveActive: no active preset");
      if (isSystemPresetId(id)) {
        throw new Error("[atscript-ui] saveActive: system presets cannot be overwritten");
      }
      // Reuse the active preset's existing aspect mask — never widens.
      const existing = storedActiveSnapshot.value;
      const mask: AspectMask = {};
      for (const aspect of availableAspects) {
        if ((existing as Record<string, unknown>)[aspect] !== undefined) mask[aspect] = true;
      }
      // Entries on fields this caller cannot see were pruned on apply; put
      // them back, or overwriting would silently destroy them.
      const captured = captureSnapshot(mask);
      const dropped = prunedActive.value.dropped;
      const own = dropped ? restoreDroppedEntries(captured, dropped) : captured;
      // Aspects this table does not have belong to another one with the same key.
      await handle.savePreset({ ...existing, ...own });
      clearLocalDraft();
    });
  }

  function saveAs(
    label: string,
    saveOpts: { aspects?: AspectMask; public?: boolean } = {},
  ): Promise<string> {
    return track(async () => {
      const handle = requirePresets();
      const id = await handle.savePresetAs(label, captureSnapshot(saveOpts.aspects), {
        public: saveOpts.public,
      });
      clearLocalDraft();
      return id;
    });
  }

  function rename(id: string, label: string): Promise<void> {
    return track(async () => {
      await requirePresets().renamePreset(id, label);
    });
  }

  function remove(id: string): Promise<void> {
    return track(async () => {
      const handle = requirePresets();
      const wasActive = activeId.value === id;
      await handle.deletePreset(id);
      if (wasActive) {
        // Re-apply Standard so state arrays reset to baseline.
        apply(STANDARD_PRESET_ID);
        clearLocalDraft();
      }
    });
  }

  function togglePublic(id: string): Promise<void> {
    return track(async () => {
      await requirePresets().togglePublic(id);
    });
  }

  function setDefault(id: string | null): Promise<void> {
    return track(async () => {
      await requirePresets().setDefault(id);
    });
  }

  function toggleFav(id: string): Promise<void> {
    return track(async () => {
      await requirePresets().toggleFav(id);
    });
  }

  function setFavorites(ids: string[]): Promise<void> {
    return track(async () => {
      await requirePresets().setFavorites(ids);
    });
  }

  // When the preset feature is off, batch is a pass-through so callers can
  // wrap unconditionally without checking `available`.
  function batch<T>(fn: () => Promise<T>): Promise<T> {
    // Tracked like a mutator so the whole batch is ONE error frame: the
    // mutators inside it are nested and never clear an earlier failure.
    return track(() => (opts.presetsHandle ? opts.presetsHandle.batch(fn) : fn()));
  }

  function resolveDefaultId(): string {
    const pinned = defaultId.value;
    if (!pinned) return STANDARD_PRESET_ID;
    if (isSystemPresetId(pinned)) {
      return systemPresetsById.value.has(pinned) ? pinned : STANDARD_PRESET_ID;
    }
    return presetsById.value.has(pinned) ? pinned : STANDARD_PRESET_ID;
  }

  let bootstrapped = false;
  /** Mirrors the draft to storage from the bootstrap on, while started. */
  let draftScope: EffectScope | undefined;

  function persistDraft(): void {
    if (!opts.draftHandle || !opts.persistDrafts) return;
    // Stopped as a scope: a write already on its way still lands.
    const scope = (draftScope = effectScope(true));
    scope.run(() =>
      opts.draftHandle!.watchAndPersist(
        () => captureSnapshot(),
        () => comparedSnapshot.value,
      ),
    );
  }

  function applyDefault(): void {
    bootstrapped = true;
    // Compose default + persisted draft into one snapshot then apply
    // once — halves per-aspect ref writes vs two back-to-back applies.
    const id = resolveDefaultId();
    const { snapshot, nextActiveId } = resolveSnapshot(id);
    const base = isSystemPresetId(id) ? expandSystemSnapshot(snapshot, id) : snapshot;
    const merged = opts.draftHandle && opts.persistDrafts ? opts.draftHandle.hydrate(base) : base;
    // Pruned here so the report names the default preset (the draft
    // lies over it); `apply` then finds nothing more to drop.
    apply(pruneForApply(merged, nextActiveId));
    // apply(snapshot) doesn't touch activeId; set it explicitly.
    activeId.value = nextActiveId;
    persistDraft();
    // Release the gate after apply()'s writes settle.
    void nextTick(() => {
      gate.value = true;
    });
  }

  function start(): () => void {
    if (!opts.presetsHandle) return () => {};
    const handle = opts.presetsHandle;
    // Waits for the presets AND the table definition, so the default preset
    // is applied once, already pruned. Nothing reads it earlier: the first
    // query and the URL bridge both wait for this gate.
    const knownReady = () => !opts.knownFields || opts.knownFields.value !== null;
    let stop: (() => void) | undefined;
    if (bootstrapped) persistDraft();
    else {
      stop = watch(
        () => !handle.loading.value && knownReady(),
        (ready) => {
          if (!ready || bootstrapped) return;
          // `immediate` can fire before `stop` is assigned — stopped below then.
          stop?.();
          applyDefault();
        },
        { immediate: true },
      );
      if (bootstrapped) stop();
    }
    return () => {
      stop?.();
      // After the pending flush: a change made in the same tick is still saved.
      const scope = draftScope;
      draftScope = undefined;
      if (scope) void nextTick(() => scope.stop());
    };
  }

  const slice: PresetStateSlice = {
    presets,
    presetsById,
    userConf,
    favoriteIds,
    defaultId,
    capabilities,
    systemPresets,
    systemPresetsById,
    get availableAspects() {
      return shownAspects.value;
    },
    get systemAspects() {
      return shownSystemAspects.value;
    },
    ownedAspects,
    available,
    activeId,
    activeSnapshot,
    droppedFields,
    isDirty,
    canSaveActive,
    currentUser,
    isOwned: (id: string) => handle.isOwned(id),
    dialogOpen,
    ready,
    captureSnapshot,
    apply,
    resetActive,
    clearLocalDraft,
    resolveDefaultId,
    saveActive,
    saveAs,
    rename,
    remove,
    togglePublic,
    setDefault,
    toggleFav,
    setFavorites,
    batch,
    lastError,
  };

  return { slice, internals: { gate, start } };
}

function shallowEqual(a: Record<string, string>, b: Record<string, string>): boolean {
  const keys = Object.keys(a);
  if (keys.length !== Object.keys(b).length) return false;
  for (const k of keys) if (a[k] !== b[k]) return false;
  return true;
}

function inertMutator(): never {
  throw new Error("[atscript-ui] presets feature not configured (preset.url missing)");
}

// Inert UsePresetsReturn used when the preset feature isn't configured.
// Every reactive field still reads through `handle.*` — no fallback
// aliasing in the consumer.
function createInertHandle(fallbackSystemPresets?: SystemPreset[], t?: UiT): UsePresetsReturn {
  const systemList = fallbackSystemPresets ?? resolveSystemPresets(undefined, t);
  const systemPresets = computed(() => systemList);
  const systemPresetsById = computed(() => {
    const map = new Map<string, SystemPreset>();
    for (const sp of systemList) map.set(sp.id, sp);
    return map;
  });
  return {
    presets: shallowRef([]),
    presetsById: computed(() => new Map<string, AsPresetEntryRow>()),
    userConf: shallowRef(null),
    favoriteIds: computed(() => new Set<string>()),
    defaultId: computed(() => null),
    capabilities: ref(null),
    systemPresets,
    systemPresetsById,
    available: computed(() => false),
    loading: ref(false),
    error: ref(null),
    currentUser: computed(() => null),
    activePresetId: ref(null),
    activePreset: computed(() => null),
    isOwned: () => false,
    reload: async () => {},
    batch: <T>(fn: () => Promise<T>) => fn(),
    savePreset: inertMutator,
    savePresetAs: inertMutator,
    renamePreset: inertMutator,
    deletePreset: inertMutator,
    togglePublic: inertMutator,
    setDefault: inertMutator,
    toggleFav: inertMutator,
    setFavorites: inertMutator,
  };
}
