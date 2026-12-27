import { onBeforeUpdate, shallowRef, type ShallowRef, type Slots } from "vue";

/**
 * A number that moves when the functions of `source` change, or which of them there are. For rows
 * that render the slots of the table around them (`<AsTableSlot>`): with it as a prop a row renders
 * again just when what the app shows in it could be another.
 *
 * @internal
 */
export function useSlotRev(
  source: () => Slots,
  isOfRow: (name: string) => boolean = () => true,
): Readonly<ShallowRef<number>> {
  const rev = shallowRef(0);
  const read = () => new Map(Object.entries(source()).filter(([name]) => isOfRow(name)));
  let last = read();
  onBeforeUpdate(() => {
    const next = read();
    if (next.size === last.size && [...next].every(([name, fn]) => last.get(name) === fn)) return;
    last = next;
    rev.value++;
  });
  return rev;
}
