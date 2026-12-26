import type { FilterExpr } from "@atscript/db-client";
import { mergeFilters } from "../shared/merge-filters";
import { codeOf } from "../shared/value-label";
import { clientStore } from "./client-store";
import { valueHelpSource, type ValueHelpSourceOptions } from "./source";
import { feedValueHelpTexts } from "./texts";
import type { ValueHelpInfo } from "./types";

/** Codes per request: they travel in its address. */
const BATCH = 50;

/**
 * Which of `values` the dictionary of `info` has, in the binding's scope, as codes (`"7"` for `7`).
 * The texts of the rows found are known from then on. Rejects when the dictionary cannot be read.
 *
 * @internal Shared with `@atscript/ui-core`.
 */
export async function knownValueHelpCodes(
  info: ValueHelpInfo,
  values: readonly unknown[],
  options?: ValueHelpSourceOptions,
): Promise<Set<string>> {
  const source = valueHelpSource(info, options);
  const resolved = await source.resolve();
  const { client } = source.entry;
  const store = clientStore(client);
  const key = info.targetField;
  const label = resolved.label?.field;
  const known = new Set<string>();
  const read = async (codes: readonly unknown[]) => {
    const rows = (await client.query({
      filter: mergeFilters(info.filter, { [key]: { $in: codes } } as FilterExpr),
      controls: {
        $select: label && label !== key ? [key, label] : [key],
        $limit: codes.length * 2,
      },
    } as never)) as Record<string, unknown>[];
    feedValueHelpTexts(store, info, resolved, rows);
    for (const row of rows) {
      const code = codeOf(row[key]);
      if (code !== undefined) known.add(code);
    }
  };
  const batches: Promise<void>[] = [];
  for (let at = 0; at < values.length; at += BATCH)
    batches.push(read(values.slice(at, at + BATCH)));
  await Promise.all(batches);
  return known;
}
