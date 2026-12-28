import { stableValueKey, type ColumnDef } from "@atscript/ui";
import {
  canReverse,
  groupFilter,
  groupKey,
  levelKey,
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
import {
  ageOf,
  DEVICE_ONLY,
  isByLoss,
  isSince,
  oldestOf,
  shownError,
  type DataAge,
} from "../../network";
import {
  computed,
  createKeepSame,
  ref,
  saysSame,
  type ComputedRef,
  type Unit,
} from "../../reactivity";
import { startUnits } from "../../units";
import { serverWaitOf } from "../server-wait";
import type { ReactiveTableState } from "../types";
import { createGroupLinks, type LinkOfGroup } from "./group-links";
import { groupingListsOf } from "./lists";
import { orUnknown } from "./loader";
import { requestShareOf, toError } from "./request-share";
import { createRounds, pageSizeOf, type Round } from "./rounds";
import { createSearchNote, type SearchNotePart } from "./search-note";
import {
  createSingleRows,
  type AllRowsRow,
  type SingleRow,
  type SingleRowsOptions,
} from "./single-rows";
import { createGroupingTexts, type TotalCell } from "./texts";
import type { TotalRow } from "./total-list";
import { createTotalsPart } from "./totals";

export interface TableGroupsOptions {
  /** Groups a level loads at once: 50 by default, 100 at most. */
  pageSize?: number;
  /**
   * The groups of the last level open too, and have single rows below them: `rows` then also has
   * those of `kind` `"row"` and `"rows"`. `null`: they do not, as by default.
   */
  singleRows?: SingleRowsOptions | null;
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
  /**
   * There is a level below it, or its rows with `singleRows`; without either its rows can be shown
   * elsewhere (`filterOf`, `linkOf`).
   */
  canOpen: boolean;
  open: boolean;
  /** It is open, and what is in it is on its way. */
  loading: boolean;
  /** Its numbers are from before the last change; the new ones are on their way. */
  outdated: boolean;
}

const ROW_COUNT = totalKey({ fn: "count", field: "*" });

/** How many rows are in a group, where the table shows that total and its number is no old one. */
export function rowCountOf({ cells, outdated }: GroupRow): number | undefined {
  if (outdated) return undefined;
  const value = cells.find(({ key }) => key === ROW_COUNT)?.lines[0]?.entry?.value;
  return value === undefined || value === null ? undefined : Number(value);
}

/** Rows as high as "no data" or an error with its button. */
const MESSAGE_ROWS = 8;

/**
 * The `maxRows` of a window table with the rows of a group: as many as the group says it has, from
 * the start. A message in their place needs its own room, also where there would be one row.
 */
export const roomOf = (count: number | undefined, isMessage: boolean): number | undefined =>
  isMessage && count !== undefined ? Math.max(count, MESSAGE_ROWS) : count;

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
  /** `"rows"`: it is about the single rows of its group (`singleRows`). */
  of: "groups" | "rows";
  error: Error;
}

export type TableGroupsRow = GroupRow | MoreGroupsRow | FailedGroupsRow;

/** What `rows` has with `singleRows`. */
export type TableGroupsOrSingleRow = TableGroupsRow | SingleRow | AllRowsRow;

/** The header of a total, with what its menu has. */
export interface TotalHeader extends TotalRow {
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
export interface TableGroups<R extends TableGroupsOrSingleRow = TableGroupsRow>
  extends Unit, SearchNotePart {
  /**
   * What there is to see, from the top: a flat list, each row the same object while it says the
   * same. Empty while `error` is there.
   */
  rows: ComputedRef<R[]>;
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
  /**
   * The first level or the totals over all rows are on their way; at the first load only until the
   * groups are there. Not during a silent refresh.
   */
  loading: ComputedRef<boolean>;
  /** The same, and older numbers are there meanwhile. Without them there is nothing to show yet. */
  outdated: ComputedRef<boolean>;
  /** Why these could not be loaded; `refresh` asks again. Deeper levels have a row that says so. */
  error: ComputedRef<Error | null>;
  /** Everything is loaded, and no row matches. Not where neither levels nor totals are chosen. */
  isEmpty: ComputedRef<boolean>;
  /** This user may see no field to group by and none to total: there is nothing to choose either. */
  hasNothing: ComputedRef<boolean>;
  /** For a screen reader: how many groups or rows the one opened last has, or the `note`. */
  message: ComputedRef<string>;
  /**
   * `openAll` has stopped at its limit, and how to go on, until the next change; or that the server
   * is busy, while groups wait for it for more than two seconds. Else empty.
   */
  note: ComputedRef<string>;

  /** Opens or closes a group. */
  toggle: (row: TableGroupsOrSingleRow) => void;
  /**
   * Opens the loaded groups, level by level, up to 100 in one call, but not their single rows. `stopped`: it has not opened all
   * of them; another call goes on.
   */
  openAll: () => Promise<{ opened: number; stopped: boolean }>;
  closeAll: () => void;
  /**
   * Gets the groups behind those of a "more" row, or asks again for those of a "failed" one. Gives
   * the key of the first new group.
   */
  loadMore: (row: TableGroupsOrSingleRow) => Promise<string | undefined>;
  /** Loads all numbers again. Gives the key of the first group. */
  refresh: () => Promise<string | undefined>;
  /**
   * The single rows of a group, for a table of their own: `filter` for its `forceFilters` (with the
   * filters of this table), `search` and `index` as this table has them. Without a row: all of them.
   */
  filterOf: (row?: TableGroupsOrSingleRow) => SelectionQuery;
  /**
   * For a click, a double click or a key on a single row (`singleRows`): what the table does with
   * the main action of a row. A click with a key on its link is the browser's.
   */
  openRow: (row: SingleRow, event: KeyboardEvent | MouseEvent) => void;
  /**
   * The link to a page of the app with the rows of a group: the group, the filters, the search and
   * the sorters of this table are in the address, and a table there that is connected with the
   * router reads them. `undefined` where no address says exactly these rows, or it would be too long.
   */
  linkOf: LinkOfGroup;
  /** Whether the groups can be sorted by `total`; if not, its header says why. */
  canSort: (total: GroupingTotal) => boolean;
  /**
   * Sorts by a total or by the groups themselves. Without a direction: a total with the largest
   * first, the groups ascending; again, the other way round.
   */
  sortBy: (what: GroupingTotal | "group", direction?: "asc" | "desc") => void;
}

/**
 * The group whose button takes the focus in place of that of `row`: itself, else the nearest one
 * around it that is still there, else the first one. `undefined`: there is none.
 */
export function nearestGroup(
  rows: readonly TableGroupsOrSingleRow[],
  { path }: GroupRow,
): string | undefined {
  const keys = new Set(rows.map(({ key }) => key));
  for (let depth = path.length; depth > 0; depth--) {
    const key = groupKey(path.slice(0, depth));
    if (keys.has(key)) return key;
  }
  return rows[0]?.key;
}

const MAX_OPENED = 100;
/** More lines of totals than this would cover the groups if they stayed in view. */
const TALL = 4;
const TALL_ON_PHONE = 2;

const linesOf = (cells: readonly TotalCell[]) =>
  Math.max(0, ...cells.map(({ lines }) => lines.length));

/** Where the line over all rows scrolls with the groups (`data-tall`); `undefined`: it stays in view. */
export function tallOf({ cells }: { cells: readonly TotalCell[] }): "always" | "phone" | undefined {
  const lines = linesOf(cells);
  if (lines > TALL) return "always";
  return lines > TALL_ON_PHONE ? "phone" : undefined;
}
/** Long enough to put answers together, too short to be noticed. */
const SHOW_EVERY_MS = 100;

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
  /** The scope of `signature`. */
  scopeKey: string | undefined;
  /** What `groups` are, whenever they were asked for. */
  place: string | undefined;
  /** How old they are. */
  age: DataAge | undefined;
  /** How many groups the user asked for with "more", until they are there or refused. */
  wanted: number;
  /** The signature for which `settled` turned out to be wrong. */
  unsettledFor: string | undefined;
  /** Of the last request; with groups: that for more of them. */
  error: Error | null;
  load: Load | undefined;
}

/** What a level shows. */
type Shown = Pick<Level, "groups" | "next" | "more" | "place" | "age">;

const TOP = groupKey([]);
const keyOf = ({ key }: { key: string }) => key;

function drop(level: Level | undefined): void {
  level?.load?.abort.abort();
  if (level) Object.assign(level, { load: undefined, wanted: 0 });
}

/** Whether two results of one group have their amounts in other currencies or units. */
const hasOtherRefs = (a: TotalsGroup, b: TotalsGroup): boolean =>
  Object.entries(a.totals).some(
    ([key, [entry]]) => stableValueKey(entry?.refs) !== stableValueKey(b.totals[key]?.[0]?.refs),
  );

export function createTableGroups(
  state: ReactiveTableState,
  options: () => TableGroupsOptions & { singleRows: SingleRowsOptions | null },
): TableGroups<TableGroupsOrSingleRow>;
export function createTableGroups(
  state: ReactiveTableState,
  options?: () => TableGroupsOptions,
): TableGroups;
export function createTableGroups(
  state: ReactiveTableState,
  options: () => TableGroupsOptions = () => ({}),
): TableGroups<TableGroupsOrSingleRow> {
  const { grouped } = state;
  const share = requestShareOf(state);
  const { isBusy } = serverWaitOf(state);
  const texts = createGroupingTexts(state);
  const lists = groupingListsOf(state);
  const line = createTotalsPart(
    state,
    () => ({}),
    // For the levels that wait for what it finds.
    () => landed(),
  );

  const all = line.view;
  const singles = createSingleRows(state, {
    options: () => options().singleRows,
    share,
    texts,
    round: () => round,
    queryOf: (path) => rowsOf(path),
    landed: () => landed(),
  });

  /** By the key of the group they are in. Plain: `version` tells of every change. */
  const levels = new Map<string, Level>();
  const open = new Set<string>();
  const version = ref(0);
  let round: Round | null = null;
  /** The group `message` is about. */
  let openedLast: string | undefined;
  /** How many groups were open when `openAll` stopped at its limit; `0`: it has not. */
  let stoppedAt = 0;
  let openings = 0;
  /**
   * The last groups at the top, while others cannot be loaded without a connection: the user may go
   * back.
   */
  let kept: Shown | undefined;
  let waiting: (() => void)[] = [];
  /** An answer was shown a moment ago: those that follow wait for its end. */
  let pause: ReturnType<typeof setTimeout> | undefined;
  /** An answer has come that is not shown yet. */
  let isBehind = false;

  function changed(): void {
    isBehind = false;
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
    const sortedBy = sort?.total && totalKey(sort.total);
    const what = JSON.stringify([totals.map(totalKey).toSorted(), sortedBy]);
    const direction = sort?.direction ?? "asc";
    return { by, totals, sort, direction, what, keys: by.map(levelKey) };
  });

  function signatureOf(
    depth: number,
    direction = plan.value!.direction,
    of = round!.signature,
  ): string {
    const { by, keys, what } = plan.value!;
    const hasPeriod = by.slice(0, depth + 1).some((level) => level.period);
    const clock = hasPeriod ? round!.clockKey : "";
    return [of, clock, what, keys[depth], direction].join(" ");
  }

  /** What names the groups of a level, whenever they are asked for. */
  const placeOf = (depth: number) => signatureOf(depth, undefined, round!.scopeKey);

  /** A silent refresh shows where there are no numbers yet that could stay. */
  const isSilent = (level: Level) => round!.silent && level.signature !== undefined && !level.error;

  /** Whether the user waits for the numbers of a level. */
  function isOutdated(level: Level): boolean {
    if (!round || grouped.isHeld.value || isSilent(level)) return false;
    return level.signature !== signatureOf(level.path.length) && !canTurn(level);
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
    // First of all, so that nothing new waits behind them.
    if (next && plan.value) {
      for (const level of levels.values()) {
        if (level.load && level.load.signature !== signatureOf(level.path.length)) cancel(level);
      }
      singles.cancelOld();
    }
    line.run(next);
    told();
    sync();
    // Closed levels are kept for the numbers they were loaded for.
    const visible = new Set(next ? visibleLevels() : []);
    for (const [key, level] of levels) {
      const depth = level.path.length;
      if (visible.has(level)) continue;
      if (next && levelIn(key, depth)) {
        turn(level);
        if (level.signature === signatureOf(depth)) continue;
      }
      drop(level);
      levels.delete(key);
    }
    singles.sweep((key) => [...visible].some((one) => one.groups.some((g) => g.key === key)));
    changed();
  }

  function sync(): void {
    loadMissing();
    changed();
  }

  /**
   * An answer has come. Alone it is shown at once; of many open groups, each with an answer of its
   * own, those that come close together are shown together. No frame: there is none in a hidden tab.
   */
  function landed(): void {
    loadMissing();
    if (!singles.isBusy() && ![...levels.values()].some((level) => level.load)) {
      clearTimeout(pause);
      pause = undefined;
      changed();
    } else if (pause !== undefined) {
      isBehind = true;
    } else {
      changed();
      pause = setTimeout(() => {
        pause = undefined;
        if (isBehind) landed();
      }, SHOW_EVERY_MS);
    }
  }

  /** Loads each visible level whose numbers are missing or old. Those in a group follow the group. */
  function loadMissing(): void {
    if (!rounds.isRunning() || grouped.isHeld.value || !round || !plan.value) return;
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
          scopeKey: undefined,
          place: undefined,
          age: undefined,
          wanted: 0,
          unsettledFor: undefined,
          error: null,
          load: undefined,
        };
        levels.set(at, level);
      }
      const signature = signatureOf(depth);
      turn(level);
      if (level.signature !== signature && isRead(level)) {
        drop(level);
        if (level.unsettledFor === level.signature) level.unsettledFor = signature;
        level.signature = signature;
      }
      if (level.signature !== signature) {
        if (level.load?.signature !== signature) load(level, signature);
        if (level.signature !== signature) return;
      }
      // "More" was asked for, and something in between has cancelled it.
      if (level.wanted && !level.load) load(level, signature, true);
      const isLast = depth === by.length - 1;
      for (const { key, group } of level.groups) {
        if (isLast && singles.isOpen(key)) singles.need(key, group.path);
        if (!isLast && open.has(key)) visit(key, group.path);
      }
    };
    visit(TOP, []);
  }

  /** Whether what a level has need not be read for the round: it has come since the loss. */
  function isRead(level: Level): boolean {
    const { since } = round!;
    if (level.wanted) return false;
    if (level.error) return since === DEVICE_ONLY && !level.load && level.signature !== undefined;
    return level.place === placeOf(level.path.length) && isSince(level.age, since);
  }

  /** Whether a level can be sorted as asked only with what the line over all rows finds. */
  function needsLine(parent: readonly GroupStep[]): boolean {
    const total = plan.value!.sort?.total;
    if (!total) return false;
    const place = { scope: round!.scope, parent, settled: line.settled(round!) };
    return totalSortIssue(state.tableDef.value!, total, place) !== undefined;
  }

  /**
   * Where only the direction is another one and all groups are there, they are the answer of the
   * server the other way round: nothing is asked for.
   */
  function canTurn(level: Level): boolean {
    const { sort, direction } = plan.value!;
    if (level.more || level.error) return false;
    const before = signatureOf(level.path.length, direction === "asc" ? "desc" : "asc");
    if (level.signature !== before) return false;
    // Sorted by the group in place of the total, in both directions.
    if (needsLine(level.path) || level.unsettledFor === level.signature) return false;
    const groups = level.groups.map(({ group }) => group);
    return canReverse(state.tableDef.value!, groups, sort?.total);
  }
  function turn(level: Level): void {
    if (!canTurn(level)) return;
    level.groups.reverse();
    const depth = level.path.length;
    level.signature = signatureOf(depth);
    level.place = placeOf(depth);
  }

  /** A refresh or a sort does not take back the "more" of the user; another filter does. */
  function cancel(level: Level): void {
    const wanted = level.scopeKey === round!.scopeKey ? level.wanted : 0;
    drop(level);
    level.wanted = wanted;
  }

  function load(level: Level, signature: string, isMore = false): void {
    cancel(level);
    const silent = isSilent(level);
    if (needsLine(level.path)) {
      const isQuiet = silent && !level.wanted;
      if (line.isComing(round!, !isQuiet)) return;
      if (isQuiet && line.settled() && !line.settled(round!)) {
        // The silent refresh of the line has failed: the level keeps its order and its numbers too.
        level.signature = signature;
        return;
      }
    }
    level.load = { signature, isMore, silent, abort: new AbortController() };
    void ask(level, level.load, round!);
  }

  async function ask(level: Level, mine: Load, round: Round): Promise<void> {
    const { signature, isMore, silent, abort } = mine;
    const { scope, scopeKey, clock, epoch } = round;
    const { totals, sort } = plan.value!;
    const { path: parent, by } = level;
    const limit = pageSizeOf(options().pageSize);
    const groups = new Map(isMore ? level.groups.map(({ key, group }) => [key, group]) : []);
    // Loaded again for the same rows, a level has as many groups as before, page by page.
    const before = level.scopeKey === round!.scopeKey ? level.groups.length : 0;
    const wanted = Math.max(limit, before, level.wanted);
    let settled = level.unsettledFor === signature ? undefined : line.settled(round!);
    let skip = isMore ? level.next : 0;
    let more = true;
    const place = placeOf(parent.length);
    const ages = isMore ? [level.age] : [];
    try {
      while (more && groups.size < wanted) {
        const page = await loadTotals(
          state.tableDef.value!,
          { scope, parent, by, totals, sort, limit, skip, clock, settled },
          async (query) => {
            const rows = await share.ask(query, {
              epoch,
              silent: silent && !level.wanted,
              lane: parent.length > 0 ? share.open : undefined,
              signal: abort.signal,
            });
            ages.push(ageOf(rows));
            return rows;
          },
        );
        if (level.load !== mine) return;
        // Rows that came in meanwhile can move a group to the next page. In another currency it is
        // no copy: the pages so far have cut the groups, and begin again without `settled`.
        const isCut = page.groups.some((group) => {
          const known = groups.get(groupKey(group.path));
          return settled && known && hasOtherRefs(known, group);
        });
        if (isCut || page.isUnsettled) {
          settled = undefined;
          level.unsettledFor = signature;
          if (skip > 0) {
            groups.clear();
            skip = 0;
            continue;
          }
        }
        skip += page.groups.length;
        for (const group of page.groups) {
          const key = groupKey(group.path);
          if (!groups.has(key)) groups.set(key, group);
        }
        more = page.more && page.groups.length > 0;
      }
      const found = [...groups].map(([key, group]) => ({ key, group }));
      const age = oldestOf(ages);
      Object.assign(level, { groups: found, more, next: skip, error: null, place, age });
      if (parent.length === 0) kept = undefined;
      texts.load(by, [...groups.values()]);
    } catch (err) {
      if (level.load !== mine) return;
      const isCut = isByLoss(err);
      const isKept = isCut && !isMore && keep(level, place);
      // After a silent refresh that failed the numbers stay.
      if (isKept) level.error = null;
      else {
        if (!silent || level.wanted) level.error = shownError(toError(err), texts.t);
        if (!silent && !isMore) {
          Object.assign(level, { groups: [], more: false, place: undefined, age: undefined });
        }
      }
    }
    Object.assign(level, { signature, scopeKey, load: undefined, wanted: 0 });
    landed();
  }

  /** Whether the groups for `place` are there although the server gave no answer. */
  function keep(level: Level, place: string): boolean {
    const { groups, next, more, age, place: before } = level;
    if (level.path.length === 0) {
      if (before === undefined && kept?.place === place) Object.assign(level, kept);
      else if (before !== undefined && before !== place) {
        kept = { groups, next, more, age, place: before };
      }
    }
    if (level.place !== place) return false;
    level.age &&= { ...level.age, isOld: true };
    return true;
  }

  const rounds = createRounds(state, {
    also: () =>
      plan.value
        ? JSON.stringify([plan.value.what, plan.value.direction, plan.value.keys, singles.key()])
        : "",
    isAwaited: () => all.loading.value || visibleLevels().some(isOutdated),
    run,
    drop() {
      openings++;
      clearTimeout(pause);
      pause = undefined;
      line.drop();
      for (const level of levels.values()) drop(level);
      singles.drop();
      changed();
    },
  });

  // ── What it shows ───────────────────────────────────────────

  const top = () => {
    void version.value;
    return levelIn(TOP, 0);
  };
  const loading = computed(() => {
    const level = top();
    if (level && isOutdated(level)) return true;
    if (!all.loading.value) return false;
    // The first groups are there to be read, and the line over all rows comes after them.
    return !level?.groups.length || all.outdated.value || error.value !== null;
  });
  /** Whether there is anything old: during the first load and after an error there is nothing. */
  const outdated = computed(() => {
    if (!loading.value || error.value) return false;
    const level = top();
    if (!level) return all.outdated.value;
    return level.groups.length > 0 && (all.outdated.value || isOutdated(level));
  });
  const error = orUnknown(state, () => {
    const level = top();
    return all.error.value ?? (level && level.groups.length === 0 ? level.error : null);
  });
  const isEmpty = computed(() => {
    if (!state.grouping.value || grouped.isHeld.value || loading.value || error.value) return false;
    if (grouped.hasNoTotals.value) return false;
    const level = top();
    if (level) return level.groups.length === 0;
    return all.totals.value.length > 0 && all.rows.value.length === 0;
  });

  /** One group that opens changes no other row, so a component of another one renders nothing. */
  const keepRows = createKeepSame<TableGroupsOrSingleRow>(keyOf, {
    same: { path: saysSame, cells: saysSame, facts: saysSame } as object,
  });
  const keepTotals = createKeepSame<TotalHeader>(keyOf, {
    same: { fns: saysSame, previous: saysSame, next: saysSame } as object,
  });
  const rows = computed(() => {
    void version.value;
    const out: TableGroupsOrSingleRow[] = [];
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
        const isLast = depth === by.length - 1;
        const isOpen = isLast ? singles.isOpen(key) : open.has(key);
        const below = isOpen && !isLast ? levelIn(key, depth + 1) : undefined;
        const isAwaited = isLast ? singles.isLoading(key) : !below || isOutdated(below);
        const row: GroupRow = {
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
          canOpen: !isLast || singles.key() !== "",
          open: isOpen,
          loading: isOpen && !grouped.isHeld.value && isAwaited,
          outdated,
        };
        out.push(row);
        if (!isOpen) continue;
        if (isLast) out.push(...singles.rowsOf(row));
        else visit(key, depth + 1, pathText);
      }
      const parentKey = depth > 0 ? at : undefined;
      const place = { level: depth, path: level.path, parentKey, parents };
      if (level.error) {
        out.push({
          kind: "failed",
          of: "groups",
          key: `${at} failed`,
          ...place,
          error: level.error,
        });
      } else if (level.more) {
        out.push({ kind: "more", key: `${at} more`, ...place, loading: level.wanted > 0 });
      }
    };
    visit(TOP, 0, "");
    return keepRows(out);
  });

  const stopped = computed(() => {
    void version.value;
    return stoppedAt > 0 ? texts.t("UI_GROUP_OPEN_ALL_STOPPED", { count: stoppedAt }) : "";
  });
  /** An export waits as well, but says so itself. */
  const busy = computed(() => {
    if (!isBusy.value) return "";
    const isAwaited =
      all.loading.value ||
      loading.value ||
      rows.value.some((row) => (row.kind === "group" || row.kind === "more") && row.loading);
    return isAwaited ? texts.t("UI_SERVER_BUSY") : "";
  });
  const note = computed(() => [stopped.value, busy.value].filter(Boolean).join(" "));
  const message = computed(() => {
    void version.value;
    if (busy.value) return busy.value;
    if (stopped.value) return stopped.value;
    if (openedLast !== undefined && singles.isOpen(openedLast)) return singles.message(openedLast);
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

  const hasNothing = computed(
    () =>
      !!state.tableDef.value &&
      !!state.grouping.value &&
      state.dimensions.value.length === 0 &&
      grouped.offered.value.all.length === 0,
  );
  const { searchNote, clearSearch, offlineNote, ...search } = createSearchNote(state, {
    place: "body",
    isShown: () => !hasNothing.value,
    age() {
      void version.value;
      return oldestOf([
        line.age.value,
        ...visibleLevels().map((level) => level.age),
        singles.age(),
      ]);
    },
  });

  function rowsOf(path: readonly GroupStep[]): SelectionQuery {
    // Another filter may leave all rows as they are.
    void version.value;
    const { scope, clock } = round ?? { scope: grouped.scope(), clock: grouped.clock.value };
    const filter = mergeFilters(scope.filter, groupFilter(path, clock));
    return { ...scope, ...(filter && { filter }) };
  }

  const links = createGroupLinks(state);
  return {
    rows,
    total: computed(() => {
      const [whole] = all.rows.value;
      if (!whole || error.value || isEmpty.value) return null;
      // Nothing was there before either.
      const isOld = all.outdated.value || grouped.isHeld.value;
      if (isOld && top()?.groups.length === 0) return null;
      const { cells } = whole;
      return { cells, isTall: linesOf(cells) > TALL };
    }),
    totals: computed(() =>
      keepTotals(
        lists.totals.rows.value.map((info) => {
          const issue = sortIssueOf(info.total);
          const reason = texts.sortIssue(issue);
          return { ...info, direction: directionOf(info.total), issue, reason };
        }),
      ),
    ),
    depth: computed(() => plan.value?.by.length ?? 0),
    groupDirection: computed(() => directionOf()),
    loading,
    outdated,
    error,
    isEmpty,
    hasNothing,
    searchNote,
    clearSearch,
    offlineNote,
    message,
    note,

    toggle(row) {
      if (row.kind !== "group" || !row.canOpen) return;
      let isOpen: boolean;
      if (row.level === plan.value!.by.length - 1) isOpen = singles.toggle(row.key);
      else if ((isOpen = !open.delete(row.key))) open.add(row.key);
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
      singles.closeAll();
      changed();
    },
    async loadMore({ kind, path }) {
      if (path.length > 0 && path.length === plan.value?.by.length) {
        const key = groupKey(path);
        if (!singles.retry(key)) return undefined;
        sync();
        while (singles.isOpen(key) && singles.isLoading(key)) await nextChange();
        return undefined;
      }
      const level = levelIn(groupKey(path), path.length);
      if (kind === "group" || !round || !level || level.load || grouped.isHeld.value) {
        return undefined;
      }
      const signature = signatureOf(path.length);
      // To be loaded again as a whole.
      if (level.signature !== signature) return undefined;
      const known = new Set(level.groups.map(({ key }) => key));
      level.error = null;
      level.wanted = known.size + 1;
      if (known.size === 0) level.signature = undefined;
      load(level, signature, known.size > 0);
      changed();
      while (level.wanted) await nextChange();
      return level.groups.find(({ key }) => !known.has(key))?.key;
    },
    async refresh() {
      if (grouped.reload()) return undefined;
      share.refreshes++;
      rounds.now();
      while (rounds.isRunning() && loading.value) await nextChange();
      return rows.value[0]?.key;
    },
    filterOf: (row) => rowsOf(row?.path ?? []),
    openRow: singles.openRow,
    linkOf: (row, target) => links.value(row, target),
    canSort: (total) => sortIssueOf(total) === undefined,
    sortBy(what, asked) {
      const { value: grouping } = state.grouping;
      const total = what === "group" ? undefined : what;
      if (!grouping || (total && sortIssueOf(total))) return;
      const [first, second] = total ? (["desc", "asc"] as const) : (["asc", "desc"] as const);
      const direction = asked ?? (directionOf(total) === first ? second : first);
      const { sort: _, ...rest } = grouping;
      state.grouping.value = { ...rest, sort: total ? { total, direction } : { direction } };
    },

    start() {
      const stop = startUnits([search, rounds]);
      const shown = () => {
        const level = top();
        const [whole] = all.rows.value;
        const totals = whole?.cells.map(({ key, lines }) => [
          key,
          lines.flatMap(({ entry }) => entry ?? []),
        ]);
        return {
          groups: level && !isOutdated(level) ? level.groups.map(({ group }) => group) : [],
          all:
            totals && !all.outdated.value
              ? { path: [], totals: Object.fromEntries(totals) }
              : undefined,
        };
      };
      share.shown.value = shown;
      return () => {
        if (share.shown.value === shown) share.shown.value = undefined;
        stop();
      };
    },
  };
}
