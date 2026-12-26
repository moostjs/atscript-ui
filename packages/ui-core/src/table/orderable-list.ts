import {
  computed,
  ref,
  shallowRef,
  watch,
  type ComputedRef,
  type Ref,
  type Unit,
} from "../reactivity";
import { arraysEqual } from "@atscript/ui-table";
import { createEdgeScroll, followPointerDrag } from "./pointer-drag";

export interface OrderableListOptions<T> {
  items: () => readonly T[];
  valueOf: (item: T) => string;
  labelOf: (item: T) => string;
  /** The selected values, in order. Written at each change; the list follows it. */
  model: Ref<string[]>;
  /** Values that are neither moved by dragging nor deselected. */
  disabled: () => readonly string[] | undefined;
  /** Those not selected stand as `items` has them. Default: by their labels. */
  keepOrder?: () => boolean | undefined;
}

export interface OrderableItem<T> {
  value: string;
  label: string;
  data: T;
  /** Place in the whole list, also while a search shows a part of it. */
  index: number;
}

/**
 * A list to select from and to order, by buttons or by dragging. The selected ones come first at
 * the start; after that nothing moves by itself, also not when it is selected.
 */
export interface OrderableList<T> extends Unit {
  search: Ref<string>;
  /** The items matching `search`. */
  shown: ComputedRef<OrderableItem<T>[]>;
  selected: Ref<string[]>;
  isDisabled: (value: string) => boolean;
  /** Writes the model; call it after setting `selected`. */
  commit: () => void;
  /** Selects the shown items. */
  selectAll: () => void;
  /** Deselects them. */
  deselectAll: () => void;

  /** Moves an item to a place in the whole list. */
  moveTo: (index: number, target: number) => void;
  /** Moves an item past the next shown one: `-1` up, `1` down. */
  moveBy: (index: number, step: number) => void;

  /** Place of the dragged item; `-1`: none. */
  dragIndex: Ref<number>;
  /** The place it would be dropped before. */
  dropIndex: Ref<number>;
  /**
   * The `pointerdown` of an item's grip: the mouse, a pen or a finger drags the item from there. The
   * items are the elements with the role `option`, in the order of `shown`, inside of the one with
   * the role `listbox`, which scrolls. The grip needs `touch-action: none`.
   */
  onGripDown: (index: number, event: PointerEvent) => void;
  /** The drag and drop of the browser, for a list of your own. A finger cannot use it. */
  onDragStart: (index: number, event: DragEvent) => void;
  onDragOver: (index: number, event: DragEvent) => void;
  onDrop: () => void;
  /** Also a drag that was cancelled or dropped elsewhere. */
  onDragEnd: () => void;
}

export function createOrderableList<T>(opts: OrderableListOptions<T>): OrderableList<T> {
  const { model } = opts;
  const ordered = shallowRef<OrderableItem<T>[]>([]);
  const selected = ref<string[]>([]);
  const search = ref("");
  const dragIndex = ref(-1);
  const dropIndex = ref(-1);
  let endDrag = () => {};
  const disabled = computed(() => new Set(opts.disabled()));

  const shown = computed(() => {
    const term = search.value.trim().toLowerCase();
    if (!term) return ordered.value;
    return ordered.value.filter((item) => item.label.toLowerCase().includes(term));
  });

  function build() {
    // A drag knows its item by the place.
    endDrag();
    const byValue = new Map(
      opts.items().map((data) => {
        const value = opts.valueOf(data);
        return [value, { value, label: opts.labelOf(data), data }] as const;
      }),
    );
    const chosen = [...new Set(model.value ?? [])].filter((value) => byValue.has(value));
    const first = chosen.map((value) => byValue.get(value)!);
    for (const value of chosen) byValue.delete(value);
    const rest = [...byValue.values()];
    if (!opts.keepOrder?.()) rest.sort((a, b) => (a.label > b.label ? 1 : -1));
    selected.value = chosen;
    ordered.value = [...first, ...rest].map((item, index) => ({
      value: item.value,
      label: item.label || item.value,
      data: item.data,
      index,
    }));
  }

  /** Takes over what was written to the model from elsewhere; nothing for what `commit` wrote. */
  function follow() {
    const values = new Set(model.value ?? []);
    const chosen = ordered.value.filter((item) => values.has(item.value)).map((i) => i.value);
    const known = new Set(chosen);
    const asWritten = [...values].filter((value) => known.has(value));
    // Items move only when the order says so.
    if (!arraysEqual(chosen, asWritten)) build();
    else if (known.size !== selected.value.length || selected.value.some((v) => !known.has(v))) {
      selected.value = chosen;
    }
  }

  function commit() {
    const chosen = new Set(selected.value);
    model.value = ordered.value.filter((i) => chosen.has(i.value)).map((i) => i.value);
  }

  /** `target` counts without the item itself. */
  function move(index: number, target: number) {
    const next = [...ordered.value];
    const [item] = next.splice(index, 1);
    if (!item) return;
    next.splice(target, 0, item);
    ordered.value = next.map((i, at) => ({
      value: i.value,
      label: i.label,
      data: i.data,
      index: at,
    }));
    commit();
  }

  /** Place of the shown item `step` past the one at `index`. */
  function neighbour(index: number, step: number): number | undefined {
    const at = shown.value.findIndex((item) => item.index === index);
    return at < 0 ? undefined : shown.value[at + step]?.index;
  }

  /** The place to drop at with the pointer over the item at `index`: before or after it. */
  function placeAt(index: number, y: number, { top, height }: DOMRect) {
    return y - top < height / 2 ? index : (neighbour(index, 1) ?? index + 1);
  }

  function onDrop() {
    const from = dragIndex.value;
    const to = dropIndex.value;
    // `-1`: from outside of the list, or to there.
    if (from >= 0 && to >= 0) move(from, to > from ? to - 1 : to);
    onDragEnd();
  }

  function onDragEnd() {
    dragIndex.value = -1;
    dropIndex.value = -1;
  }

  function onGripDown(index: number, event: PointerEvent) {
    const item = ordered.value[index];
    if (!item || disabled.value.has(item.value) || event.button !== 0 || !event.isPrimary) return;
    const box = (event.target as Element).closest<HTMLElement>("[role=listbox]");
    if (!box) return;
    const scroll = createEdgeScroll(box, event.clientY);
    let x = 0;
    let y = 0;

    /** The place below the pointer; none outside of the list and on a locked item. */
    function placeBelow() {
      const area = box!.getBoundingClientRect();
      if (x < area.left || x >= area.right || y < area.top || y >= area.bottom) return -1;
      const rows = box!.querySelectorAll("[role=option]");
      for (const [at, over] of shown.value.entries()) {
        const rect = rows[at]?.getBoundingClientRect();
        if (!rect || y < rect.top || y >= rect.bottom) continue;
        return disabled.value.has(over.value) ? -1 : placeAt(over.index, y, rect);
      }
      return -1;
    }
    const place = () => {
      dropIndex.value = placeBelow();
    };

    endDrag();
    endDrag = followPointerDrag(event, {
      onMove(toX, toY) {
        if (dragIndex.value < 0) {
          dragIndex.value = index;
          // By itself at an edge, or by the wheel: other items come below the pointer.
          box.addEventListener("scroll", place);
        }
        x = toX;
        y = toY;
        place();
        scroll.moveTo(y);
      },
      onDrop,
      onEnd() {
        box.removeEventListener("scroll", place);
        scroll.stop();
        onDragEnd();
      },
    });
  }

  let seen: readonly T[] | undefined;
  return {
    search,
    shown,
    selected,
    isDisabled: (value) => disabled.value.has(value),
    commit,
    selectAll() {
      selected.value = [...new Set([...selected.value, ...shown.value.map((i) => i.value)])];
      commit();
    },
    deselectAll() {
      const drop = new Set(shown.value.map((i) => i.value));
      selected.value = selected.value.filter((v) => disabled.value.has(v) || !drop.has(v));
      commit();
    },
    moveTo: move,
    moveBy(index, step) {
      const target = neighbour(index, step);
      if (target !== undefined) move(index, target);
    },
    dragIndex,
    dropIndex,
    onGripDown,
    onDragStart(index, event) {
      dragIndex.value = index;
      if (event.dataTransfer) event.dataTransfer.effectAllowed = "move";
    },
    onDragOver(index, event) {
      const rect = (event.target as HTMLElement).getBoundingClientRect();
      dropIndex.value = placeAt(index, event.clientY, rect);
    },
    onDrop,
    onDragEnd,
    start() {
      const stop = watch(
        [opts.items, () => [...(model.value ?? [])]] as const,
        ([items]) => {
          // The order the user made stays over a stop and start.
          if (items === seen) follow();
          else build();
          seen = items;
        },
        { immediate: true },
      );
      return () => {
        stop();
        endDrag();
      };
    },
  };
}
