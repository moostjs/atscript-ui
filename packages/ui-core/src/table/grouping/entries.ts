import type { ColumnDef } from "@atscript/ui";
import { reorderColumnNames, type ColumnReorderPosition } from "@atscript/ui-table";
import { computed, ref, type ComputedRef, type Ref } from "../../reactivity";
import { createRowDrag } from "../row-drag";

/** What the rows of both lists have. */
export interface GroupingListRow {
  /** Stays with the row when it moves or gets another function or period: `revenue`, `revenue#2`. */
  id: string;
  field: string;
  label: string;
  /** Its place, from 1. */
  index: number;
  canMoveUp: boolean;
  canMoveDown: boolean;
  /** It is being dragged to another place. */
  dragging: boolean;
  /** Where the dragged row goes when it is dropped now: before or after this one. */
  drop: ColumnReorderPosition | undefined;
}

/** A field that can have one more row. */
export interface AddableField {
  field: string;
  label: string;
  /** `undefined` for the number of rows. */
  column: ColumnDef | undefined;
  /** It has a row already. */
  again: boolean;
}

/** The levels or the totals of a grouping, to change. It writes the grouping alone. */
export interface GroupingList<Row extends GroupingListRow = GroupingListRow> {
  /** What is chosen, in its order. */
  rows: ComputedRef<Row[]>;
  /** What can be added: fields without a row first. Those that match `search`. */
  addable: ComputedRef<AddableField[]>;
  /** There is something to add, whatever `search` says. */
  canAdd: ComputedRef<boolean>;
  search: Ref<string>;
  /** There are so many fields that a search helps. */
  hasSearch: ComputedRef<boolean>;
  /** Gives the id of the new row; `null`: nothing was added. */
  add: (field: string) => string | null;
  /** Gives the id of the row that takes the focus; `null`: there is none left. */
  remove: (id: string) => string | null;
  /** One place up (`-1`) or down (`1`). */
  move: (id: string, step: -1 | 1) => void;
  /** Moves a row before or after another one. */
  reorder: (id: string, target: string, position: ColumnReorderPosition) => void;
  /** The `pointerdown` of the grip of a row: mouse, pen and finger drag it. */
  onGripDown: (event: PointerEvent) => void;
  /** The `keydown` of the grip: arrow up and down move the row. */
  onGripKeydown: (id: string, event: KeyboardEvent) => void;
  /** The `pointerdown` of a whole chip or header: the mouse drags it. */
  onRowDown: (event: PointerEvent) => void;
}

/** With so many fields to choose from the list has a search. */
const SEARCH_FROM = 13;

type Entry<T> = T & { id: string };

/** The last change of one of the lists that are edited together, for who does not see it. */
export interface LastChange {
  /** The list it was made in, and what that is while nothing else has changed it. */
  list: object;
  name: string;
  /** The row that has changed, or the text of the one that is gone. */
  id?: string;
  removed?: string;
}

export interface EntriesOptions<T> {
  read: () => readonly T[];
  write: (next: T[]) => void;
  /** Tells an entry from the others: field and period, or function and field. */
  keyOf: (entry: T) => string;
  /** All fields there can be, in their order. */
  fields: () => Omit<AddableField, "again">[];
  /** A new entry next to `others`; `undefined`: the field has every one it can have. */
  create: (field: string, others: readonly T[]) => T | undefined;
  /** A new entry goes to the others of its field, not to the end. */
  isGrouped: boolean;
  /** What a row is called. */
  textOf: (id: string) => string | undefined;
  /** Shared by the lists. */
  last: Ref<LastChange | undefined>;
}

/** What {@link GroupingList} has without the content of its rows. */
export interface Entries<T> extends Omit<GroupingList, "rows"> {
  entries: ComputedRef<Entry<T>[]>;
  /** What the rows of both lists have, in the order of `entries`. */
  places: ComputedRef<Omit<GroupingListRow, "label">[]>;
  insert: (entry: T | undefined) => string | null;
  /** Makes one entry another one. */
  change: (id: string, to: T) => void;
  /** The last change, if it was made here and the list is still as it was written then. */
  lastChange: ComputedRef<LastChange | undefined>;
}

function newId(field: string, taken: readonly (string | undefined)[]): string {
  let id = field;
  for (let n = 2; taken.includes(id); n++) id = `${field}#${n}`;
  return id;
}

export function createEntries<T extends { field: string }>(opts: EntriesOptions<T>): Entries<T> {
  const { read, keyOf } = opts;
  const nameOf = (list: readonly T[]) => list.map(keyOf).join();
  /** The ids of what was written here; what others write is matched by its content. */
  let named: { name: string; ids: string[] } | undefined;
  const self = {};

  const entries = computed<Entry<T>[]>((before = []) => {
    const list = read();
    let ids: (string | undefined)[] = [];
    if (named?.name === nameOf(list)) ids = named.ids;
    else {
      const left = [...before];
      const take = (fits: (entry: T) => boolean) => {
        const at = left.findIndex(fits);
        return at < 0 ? undefined : left.splice(at, 1)[0]!.id;
      };
      ids = list.map((entry) => take((one) => keyOf(one) === keyOf(entry)));
      for (const [i, { field }] of list.entries()) ids[i] ??= take((one) => one.field === field);
      for (const [i, { field }] of list.entries()) ids[i] ??= newId(field, ids);
    }
    return list.map((entry, i) => ({ ...entry, id: ids[i]! }));
  });

  function write(next: readonly Entry<T>[], change: Pick<LastChange, "id" | "removed">): void {
    const list = next.map((entry) => {
      const { id: _, ...plain } = entry;
      return plain as unknown as T;
    });
    const name = nameOf(list);
    named = { name, ids: next.map(({ id }) => id) };
    opts.last.value = { list: self, name, ...change };
    opts.write(list);
  }

  function reorder(id: string, target: string, position: ColumnReorderPosition): void {
    const byId = new Map(entries.value.map((entry) => [entry.id, entry]));
    if (!byId.has(id) || !byId.has(target)) return;
    const ids = reorderColumnNames([...byId.keys()], id, target, position);
    const next = ids.map((one) => byId.get(one)!);
    write(next, { id });
  }

  function move(id: string, step: -1 | 1): void {
    const { value } = entries;
    const at = value.findIndex((entry) => entry.id === id);
    const target = value[at + step];
    if (at >= 0 && target) reorder(id, target.id, step < 0 ? "before" : "after");
  }

  function insert(entry: T | undefined): string | null {
    if (!entry) return null;
    const { value } = entries;
    const taken = value.map((one) => one.id);
    const id = newId(entry.field, taken);
    const mate = opts.isGrouped ? value.findLastIndex(({ field }) => field === entry.field) : -1;
    write(value.toSpliced(mate < 0 ? value.length : mate + 1, 0, { ...entry, id }), { id });
    return id;
  }

  const drag = createRowDrag(reorder);
  const search = ref("");
  const free = computed<AddableField[]>(() => {
    const used = new Set(entries.value.map(({ field }) => field));
    const news: AddableField[] = [];
    const more: AddableField[] = [];
    for (const one of opts.fields()) {
      if (!opts.create(one.field, entries.value)) continue;
      const again = used.has(one.field);
      (again ? more : news).push({ ...one, again });
    }
    return [...news, ...more];
  });

  return {
    entries,
    places: computed(() =>
      entries.value.map(({ id, field }, i, { length }) => ({
        id,
        field,
        index: i + 1,
        canMoveUp: i > 0,
        canMoveDown: i < length - 1,
        dragging: drag.dragged.value === id,
        drop: drag.place.value?.id === id ? drag.place.value.position : undefined,
      })),
    ),
    lastChange: computed(() => {
      const { value } = opts.last;
      return value?.list === self && value.name === nameOf(entries.value) ? value : undefined;
    }),
    addable: computed(() => {
      const term = search.value.trim().toLowerCase();
      if (!term) return free.value;
      return free.value.filter(({ label }) => label.toLowerCase().includes(term));
    }),
    canAdd: computed(() => free.value.length > 0),
    search,
    hasSearch: computed(() => opts.fields().length >= SEARCH_FROM),
    insert,
    add: (field) => insert(opts.create(field, entries.value)),
    change(id, to) {
      const next = entries.value.map((entry) => (entry.id === id ? { ...to, id } : entry));
      write(next, { id });
    },
    remove(id) {
      const { value } = entries;
      const at = value.findIndex((entry) => entry.id === id);
      if (at < 0) return null;
      const next = value.toSpliced(at, 1);
      write(next, { removed: opts.textOf(id) });
      return (next[at] ?? next.at(-1))?.id ?? null;
    },
    move,
    reorder,
    onGripDown: drag.onDown,
    onRowDown(event) {
      if (event.pointerType === "mouse") drag.onDown(event);
    },
    onGripKeydown(id, event) {
      const step = stepOfKey(event, { ArrowUp: -1, ArrowDown: 1 });
      if (step) move(id, step);
    },
  };
}

/** The step of an arrow key, which does nothing else then. */
export function stepOfKey(
  event: KeyboardEvent,
  steps: Readonly<Record<string, -1 | 1>>,
): -1 | 1 | undefined {
  if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return undefined;
  const step = steps[event.key];
  if (step) event.preventDefault();
  return step;
}
