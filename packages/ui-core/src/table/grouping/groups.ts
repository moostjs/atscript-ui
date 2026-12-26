import type { ColumnDef } from "@atscript/ui";
import {
  groupFilter,
  groupKey,
  loadTotals,
  mergeFilters,
  totalKey,
  totalSortIssue,
  type GroupingField,
  type GroupingTotal,
  type GroupStep,
  type SelectionQuery,
  type TotalsGroup,
  type TotalSortIssue,
} from "@atscript/ui-table";
import { computed, ref, type ComputedRef, type Unit } from "../../reactivity";
import type { ReactiveTableState } from "../types";
import { requestShareOf, toError } from "./request-share";
import { createRounds, pageSizeOf, type Round } from "./rounds";
import { createGroupingTexts, levelKey, type TotalCell, type TotalInfo } from "./texts";
import { createTotalsPart } from "./totals";

export interface TableGroupsOptions {
  /** Groups a level loads at once: 50 by default, 100 at most. */
  pageSize?: number;
}

/** A group and its totals. */
export interface GroupRow {
  kind: "group";
  key: string;
  /** How deep it stands, from 0. */
  level: number;
  /** The groups it stands in, from the top, and itself at the end. */
  path: readonly GroupStep[];
  column: ColumnDef | undefined;
  /** `null` for the rows without a value; a label such as `2026-03-01` for a period. */
  value: unknown;
  text: string;
  /** The rows without a value, or with an empty text: `text` is a word for it. */
  isEmpty: boolean;
  /** The groups it stands in: `Germany / Online`; empty at the top. */
  parents: string;
  /** Those and itself, as the title of its rows. */
  pathText: string;
  /** In the order of `totals`. */
  cells: TotalCell[];
  /** There is a level below it; without one its rows can be opened (`filterOf`). */
  canOpen: boolean;
  open: boolean;
  /** It is open, and the groups in it are on their way. */
  loading: boolean;
  /** Its numbers are from before the last change; the new ones are on their way. */
  outdated: boolean;
}

/** About the groups in one group, or at the top; it stands behind the last one of them. */
interface NoteRow {
  key: string;
  /** That of the groups it is about. */
  level: number;
  /** The group they stand in; empty at the top. */
  path: readonly GroupStep[];
  /** Its row; `undefined` at the top. */
  parentKey: string | undefined;
  /** Its text: `Germany / Online`; empty at the top. */
  parents: string;
}

/** There are groups behind those above it: `loadMore` gets them. */
export interface MoreGroupsRow extends NoteRow {
  kind: "more";
  loading: boolean;
}

/** The groups that belong here could not be loaded: `loadMore` asks again. */
export interface FailedGroupsRow extends NoteRow {
  kind: "failed";
  error: Error;
}

export type TableGroupsRow = GroupRow | MoreGroupsRow | FailedGroupsRow;

/** The header of a total. */
export interface TotalHeader extends TotalInfo {
  /** How the groups are sorted by it. */
  direction: "asc" | "desc" | undefined;
  /** Why they cannot be sorted by it: it has a value per currency or unit. */
  issue: TotalSortIssue | undefined;
  /** The same in words. */
  reason: string | undefined;
}

/**
 * The groups of a table with totals (`state.grouping`): a level loads when its group is opened. The
 * levels, the totals and the sort are changed through the model alone.
 */
export interface TableGroups extends Unit {
  /** What there is to see, from the top: a flat list. Empty while `error` is there. */
  rows: ComputedRef<TableGroupsRow[]>;
  /**
   * The totals over all rows, in the order of `totals`; `null` before they are loaded, with an
   * `error`, without totals and in a table without data. `isTall`: more than 4 lines.
   */
  total: ComputedRef<{ cells: TotalCell[]; isTall: boolean } | null>;
  totals: ComputedRef<TotalHeader[]>;
  /** How many levels the groups have. */
  depth: ComputedRef<number>;
  /** How the groups are sorted by themselves; `undefined`: by a total. */
  groupDirection: ComputedRef<"asc" | "desc" | undefined>;
  /** The first level or the totals over all rows are on their way. Not during a silent refresh. */
  loading: ComputedRef<boolean>;
  /** The same, and older numbers are there meanwhile. */
  outdated: ComputedRef<boolean>;
  /** Why these could not be loaded; `refresh` asks again. Deeper levels have a row that says so. */
  error: ComputedRef<Error | null>;
  /** Everything is loaded, and there is no group (with levels) or no total to show. */
  isEmpty: ComputedRef<boolean>;
  /** For a screen reader: how many groups the one opened last has, or the `note`. */
  message: ComputedRef<string>;
  /** `openAll` has stopped at its limit, and how to go on; empty after the next change. */
  note: ComputedRef<string>;

  /** Opens or closes a group. */
  toggle: (row: TableGroupsRow) => void;
  /**
   * Opens the loaded groups, level by level, up to 100 in one call. `stopped`: it has not opened all
   * of them; another call goes on.
   */
  openAll: () => Promise<{ opened: number; stopped: boolean }>;
  closeAll: () => void;
  /**
   * Gets the groups behind those of a "more" row, or asks again for those of a "failed" one. Gives
   * the key of the first new group.
   */
  loadMore: (row: TableGroupsRow) => Promise<string | undefined>;
  /** Loads all numbers again. Gives the key of the first group. */
  refresh: () => Promise<string | undefined>;
  /**
   * The single rows of a group, for a table of their own: `filter` for its `forceFilters` (with the
   * filters of this table), `search` and `index` as this table has them. Without a row: all of them.
   */
  filterOf: (row?: TableGroupsRow) => SelectionQuery;
  /** Whether the groups can be sorted by `total`; if not, its header says why. */
  canSort: (total: GroupingTotal) => boolean;
  /**
   * Sorts by a total, the largest first, or by the groups themselves, ascending; again, the other
   * way round.
   */
  sortBy: (what: GroupingTotal | "group") => void;
}

const MAX_OPENED = 100;
const TALL = 4;

interface Load {
  signature: string;
  isMore: boolean;
  silent: boolean;
  abort: AbortController;
}

/** The groups in one group, or at the top. */
interface Level {
  path: readonly GroupStep[];
  by: GroupingField;
  groups: { key: string; group: TotalsGroup }[];
  /** Results of the server so far: where the next page begins. */
  next: number;
  more: boolean;
  /** What the groups were loaded for; `undefined`: nothing yet. */
  signature: string | undefined;
  /** Of the last request; with groups: that for more of them. */
  error: Error | null;
  load: Load | undefined;
}

const TOP = groupKey([]);

function drop(level: Level | undefined): void {
  level?.load?.abort.abort();
  if (level) level.load = undefined;
}

export function createTableGroups(
  state: ReactiveTableState,
  options: () => TableGroupsOptions = () => ({}),
): TableGroups {
  const { grouped } = state;
  const share = requestShareOf(state);
  const texts = createGroupingTexts(state);
  const line = createTotalsPart(
    state,
    () => ({}),
    // For the levels that wait for what it finds.
    () => sync(),
  );

  /** By the key of the group they are in. Plain: `version` tells of every change. */
  const levels = new Map<string, Level>();
  const open = new Set<string>();
  const version = ref(0);
  let round: Round | null = null;
  let isRunning = false;
  /** The group `message` is about. */
  let openedLast: string | undefined;
  /** How many groups were open when `openAll` stopped at its limit; `0`: it has not. */
  let stoppedAt = 0;
  let openings = 0;
  let waiting: (() => void)[] = [];

  function changed(): void {
    version.value++;
    const hearers = waiting;
    waiting = [];
    for (const tell of hearers) tell();
  }
  /** Something has changed: `message` is about `group` now, or about nothing. */
  function told(group?: string): void {
    openedLast = group;
    stoppedAt = 0;
  }
  const nextChange = () => new Promise<void>((resolve) => waiting.push(resolve));

  // ── What a level is loaded for ──────────────────────────────

  const plan = computed(() => {
    const grouping = state.grouping.value;
    if (!grouping) return null;
    const { by, totals, sort } = grouping;
    const what = JSON.stringify([totals.map(totalKey).toSorted(), sort]);
    return { by, totals, sort, what, keys: by.map(levelKey) };
  });

  function signatureOf(depth: number): string {
    const { by, keys, what } = plan.value!;
    const hasPeriod = by.slice(0, depth + 1).some((level) => level.period);
    return [round!.signature, hasPeriod ? round!.clockKey : "", what, keys[depth]].join(" ");
  }

  /** A silent refresh shows where there are no numbers yet that could stay. */
  const isSilent = (level: Level) => round!.silent && level.signature !== undefined && !level.error;

  /** Whether the user waits for the numbers of a level. */
  function isOutdated(level: Level): boolean {
    return !!round && level.signature !== signatureOf(level.path.length) && !isSilent(level);
  }

  /** The level in a group, if it is the one the grouping has there. */
  function levelIn(key: string, depth: number): Level | undefined {
    const level = levels.get(key);
    return level && levelKey(level.by) === plan.value?.keys[depth] ? level : undefined;
  }

  /** The levels that can be seen, from the top. */
  function visibleLevels(): Level[] {
    const out: Level[] = [];
    const visit = (at: string, depth: number) => {
      const level = levelIn(at, depth);
      if (!level) return;
      out.push(level);
      for (const { key } of level.groups) if (open.has(key)) visit(key, depth + 1);
    };
    visit(TOP, 0);
    return out;
  }

  // ── Loading ─────────────────────────────────────────────────

  function run(next: Round | null): void {
    round = next;
    told();
    sync();
    // Closed levels are kept for the numbers they were loaded for.
    const visible = new Set(next ? visibleLevels() : []);
    for (const [key, level] of levels) {
      const depth = level.path.length;
      if (visible.has(level)) continue;
      if (next && levelIn(key, depth) && level.signature === signatureOf(depth)) continue;
      drop(level);
      levels.delete(key);
    }
    changed();
  }

  /** Loads each visible level whose numbers are missing or old. Those in a group follow the group. */
  function sync(): void {
    if (!isRunning || !round || !plan.value) return;
    const { by } = plan.value;
    const visit = (at: string, path: readonly GroupStep[]) => {
      const depth = path.length;
      if (depth >= by.length) return;
      let level = levelIn(at, depth);
      if (!level) {
        drop(levels.get(at));
        level = {
          path,
          by: by[depth]!,
          groups: [],
          next: 0,
          more: false,
          signature: undefined,
          error: null,
          load: undefined,
        };
        levels.set(at, level);
      }
      const signature = signatureOf(depth);
      if (level.signature !== signature) {
        if (level.load?.signature !== signature) load(level, signature);
        return;
      }
      for (const { key, group } of level.groups) if (open.has(key)) visit(key, group.path);
    };
    visit(TOP, []);
    changed();
  }

  /** Whether a level can be sorted as asked only with what the line over all rows finds. */
  function needsLine(parent: readonly GroupStep[]): boolean {
    const total = plan.value!.sort?.total;
    if (!total || !line.isBusy.value) return false;
    const place = { scope: round!.scope, parent };
    return totalSortIssue(state.tableDef.value!, total, place) !== undefined;
  }

  function load(level: Level, signature: string, isMore = false): void {
    drop(level);
    if (needsLine(level.path)) return;
    const silent = isSilent(level);
    level.load = { signature, isMore, silent, abort: new AbortController() };
    void ask(level, level.load, round!);
  }

  async function ask(level: Level, mine: Load, { scope, clock, epoch }: Round): Promise<void> {
    const { signature, isMore, silent, abort } = mine;
    const { totals, sort } = plan.value!;
    const { path: parent, by } = level;
    const limit = pageSizeOf(options().pageSize);
    const groups = isMore ? [...level.groups] : [];
    const keys = new Set(groups.map(({ key }) => key));
    // Loaded again, a level has as many groups as before, one page after the other.
    const wanted = isMore ? groups.length + 1 : Math.max(limit, level.groups.length);
    let skip = isMore ? level.next : 0;
    let more = true;
    try {
      while (more && groups.length < wanted) {
        const page = await loadTotals(
          state.tableDef.value!,
          { scope, parent, by, totals, sort, limit, skip, clock, settled: line.settled() },
          (query) => share.ask(query, { epoch, silent, signal: abort.signal }),
        );
        if (level.load !== mine) return;
        skip += page.groups.length;
        for (const group of page.groups) {
          // Rows that came in meanwhile move a group to the next page.
          const key = groupKey(group.path);
          if (keys.has(key)) continue;
          keys.add(key);
          groups.push({ key, group });
        }
        more = page.more && page.groups.length > 0;
      }
      Object.assign(level, { groups, more, next: skip, error: null });
      const found = groups.map(({ group }) => group);
      texts.load(by, found);
    } catch (err) {
      if (level.load !== mine) return;
      // After a silent refresh that failed the numbers stay.
      if (!silent) {
        level.error = toError(err);
        if (!isMore) Object.assign(level, { groups: [], more: false });
      }
    }
    level.signature = signature;
    level.load = undefined;
    sync();
  }

  const rounds = createRounds(state, {
    also: () => (plan.value ? JSON.stringify([plan.value.what, plan.value.keys]) : ""),
    isAwaited: () => line.loading.value || visibleLevels().some(isOutdated),
    run,
  });

  // ── What it shows ───────────────────────────────────────────

  const top = () => {
    void version.value;
    return levelIn(TOP, 0);
  };
  const loading = computed(() => {
    const level = top();
    return line.loading.value || (level !== undefined && isOutdated(level));
  });
  const error = computed(() => {
    const level = top();
    return line.error.value ?? (level && level.groups.length === 0 ? level.error : null);
  });
  const isEmpty = computed(() => {
    if (!state.grouping.value || loading.value || error.value) return false;
    const level = top();
    return level ? level.groups.length === 0 : line.rows.value.length === 0;
  });

  const rows = computed(() => {
    void version.value;
    const out: TableGroupsRow[] = [];
    if (!round || !plan.value || error.value) return out;
    const { by, totals } = plan.value;
    const visit = (at: string, depth: number, parents: string) => {
      const level = levelIn(at, depth);
      if (!level) return;
      const outdated = isOutdated(level);
      const column = state.tableDef.value?.columns.find((c) => c.path === level.by.field);
      for (const { key, group } of level.groups) {
        const step = group.path.at(-1)!;
        const text = texts.group(step);
        const pathText = parents ? `${parents} / ${text}` : text;
        const canOpen = depth < by.length - 1;
        const isOpen = canOpen && open.has(key);
        const below = isOpen ? levelIn(key, depth + 1) : undefined;
        out.push({
          kind: "group",
          key,
          level: depth,
          path: group.path,
          column,
          value: step.value,
          text,
          isEmpty: step.value === null || step.value === "",
          parents,
          pathText,
          cells: texts.cells(group, totals),
          canOpen,
          open: isOpen,
          loading: isOpen && (!below || isOutdated(below)),
          outdated,
        });
        if (isOpen) visit(key, depth + 1, pathText);
      }
      const parentKey = depth > 0 ? at : undefined;
      const place = { level: depth, path: level.path, parentKey, parents };
      if (level.error) {
        out.push({ kind: "failed", key: `${at} failed`, ...place, error: level.error });
      } else if (level.more) {
        out.push({ kind: "more", key: `${at} more`, ...place, loading: !!level.load?.isMore });
      }
    };
    visit(TOP, 0, "");
    return out;
  });

  const note = computed(() => {
    void version.value;
    return stoppedAt > 0 ? texts.t("UI_GROUP_OPEN_ALL_STOPPED", { count: stoppedAt }) : "";
  });
  const message = computed(() => {
    void version.value;
    if (note.value) return note.value;
    const level = openedLast === undefined ? undefined : levels.get(openedLast);
    if (!level || level.error || isOutdated(level)) return "";
    const count = level.groups.length;
    const id = count === 1 ? "UI_GROUP_OPENED_ONE" : "UI_GROUP_OPENED";
    return texts.t(id, { group: texts.path(level.path), count });
  });

  // ── Sorting ─────────────────────────────────────────────────

  /** Asked for the deepest level: a currency further up is settled there. */
  function sortIssueOf(total: GroupingTotal): TotalSortIssue | undefined {
    void version.value;
    const def = state.tableDef.value;
    if (!def || !plan.value) return undefined;
    const parent = plan.value.by.slice(0, -1).map((level) => ({ ...level, value: null }));
    const scope = round?.scope ?? grouped.scope();
    return totalSortIssue(def, total, { scope, parent, settled: line.settled() });
  }

  function directionOf(total?: GroupingTotal): "asc" | "desc" | undefined {
    const sort = plan.value?.sort;
    if (!total) return sort?.total ? undefined : (sort?.direction ?? "asc");
    return sort?.total && totalKey(sort.total) === totalKey(total) ? sort.direction : undefined;
  }

  return {
    rows,
    total: computed(() => {
      const [all] = line.rows.value;
      if (!all || error.value || isEmpty.value) return null;
      const { cells } = all;
      return { cells, isTall: cells.some(({ lines }) => lines.length > TALL) };
    }),
    totals: computed(() =>
      texts.totals(plan.value?.totals ?? []).map((info) => {
        const issue = sortIssueOf(info.total);
        const id = issue === "currencies" ? "UI_FILTER_ONE_CURRENCY" : "UI_GROUP_ONE_UNIT";
        const reason = issue && texts.t(id);
        return { ...info, direction: directionOf(info.total), issue, reason };
      }),
    ),
    depth: computed(() => plan.value?.by.length ?? 0),
    groupDirection: computed(() => directionOf()),
    loading,
    outdated: computed(
      () =>
        loading.value &&
        // The totals alone, which come first, are no groups to look at.
        (rows.value.length > 0 || (!plan.value?.by.length && line.rows.value.length > 0)),
    ),
    error,
    isEmpty,
    message,
    note,

    toggle(row) {
      if (row.kind !== "group" || !row.canOpen) return;
      const isOpen = !open.delete(row.key);
      if (isOpen) open.add(row.key);
      told(isOpen ? row.key : undefined);
      sync();
    },
    async openAll() {
      const mine = ++openings;
      told();
      let opened = 0;
      for (let depth = 0; depth < (plan.value?.by.length ?? 0) - 1; depth++) {
        const here = () => visibleLevels().filter((level) => level.path.length === depth);
        while (round && here().some((level) => level.signature !== signatureOf(depth))) {
          await nextChange();
          if (mine !== openings) return { opened, stopped: true };
        }
        const closed = here().flatMap((level) => level.groups.filter(({ key }) => !open.has(key)));
        const now = closed.slice(0, MAX_OPENED - opened);
        for (const { key } of now) open.add(key);
        opened += now.length;
        const isStopped = now.length < closed.length;
        if (isStopped) {
          stoppedAt = visibleLevels()
            .flatMap((level) => level.groups)
            .filter(({ key }) => open.has(key)).length;
        }
        sync();
        if (isStopped) return { opened, stopped: true };
      }
      return { opened, stopped: false };
    },
    closeAll() {
      openings++;
      told();
      open.clear();
      changed();
    },
    async loadMore({ kind, path }) {
      const level = levelIn(groupKey(path), path.length);
      if (kind === "group" || !round || !level || level.load) return undefined;
      const signature = signatureOf(path.length);
      // To be loaded again as a whole.
      if (level.signature !== signature) return undefined;
      const known = new Set(level.groups.map(({ key }) => key));
      level.error = null;
      if (known.size === 0) level.signature = undefined;
      load(level, signature, known.size > 0);
      changed();
      while (level.load) await nextChange();
      return level.groups.find(({ key }) => !known.has(key))?.key;
    },
    async refresh() {
      share.refreshes++;
      line.now();
      rounds.now();
      while (isRunning && loading.value) await nextChange();
      return rows.value[0]?.key;
    },
    filterOf(row) {
      const { scope, clock } = round ?? { scope: grouped.scope(), clock: grouped.clock.value };
      const filter = mergeFilters(scope.filter, groupFilter(row?.path ?? [], clock));
      return { ...scope, ...(filter && { filter }) };
    },
    canSort: (total) => sortIssueOf(total) === undefined,
    sortBy(what) {
      const { value: grouping } = state.grouping;
      const total = what === "group" ? undefined : what;
      if (!grouping || (total && sortIssueOf(total))) return;
      const [first, second] = total ? (["desc", "asc"] as const) : (["asc", "desc"] as const);
      const direction = directionOf(total) === first ? second : first;
      const { sort: _, ...rest } = grouping;
      state.grouping.value = { ...rest, sort: total ? { total, direction } : { direction } };
    },

    start() {
      isRunning = true;
      const stopLine = line.start();
      const stop = rounds.start();
      return () => {
        isRunning = false;
        stop();
        stopLine();
        // Unless it starts again at once.
        queueMicrotask(() => {
          if (isRunning) return;
          openings++;
          for (const level of levels.values()) drop(level);
          changed();
        });
      };
    },
  };
}
