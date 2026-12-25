/** Whether a field's plain `field=value` in the address is a filter of the table. */
export type OwnsField = (path: string) => boolean;

let writer: OwnsField | undefined;

/**
 * Runs `write`, which hands the table's query string to the app. A bridge the app writes it with
 * learns in it which keys of the address are filters of the table ({@link isWritersField}): it knows
 * no columns, and what it gets is a text, as `v-model` hands over nothing else.
 */
export function writeAs(owns: OwnsField, write: () => void): void {
  const before = writer;
  writer = owns;
  try {
    write();
  } finally {
    writer = before;
  }
}

/** Whether `path` is a filter of the table that writes the address now. */
export const isWritersField: OwnsField = (path) => writer?.(path) ?? false;
