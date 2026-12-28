import { ref, shallowRef } from "../reactivity";
import type { PageResult } from "@atscript/db-client";
import { optionValue, type ColumnDef, type UiT } from "@atscript/ui";
import { isByLoss, learn, shownError } from "../network";
import type { ReactiveTableState } from "./types";

type Row = Record<string, unknown>;

/** The single "Value" column of an options or distinct-values picker table (rows carry `__value` / `__label`). */
export function valueColumn(sortable: boolean, t: UiT): ColumnDef {
  return {
    path: "__label",
    label: t("UI_TABLE_VALUE"),
    type: "text",
    sortable,
    filterable: false,
    nullable: false,
    order: 0,
  };
}

/**
 * The rows of an options picker table, one per option of `column`: `__value`
 * — the typed literal (`true`, `3`) the server's filter accepts — `__label`
 * and `__key`. The inline dropdown and the dialog list the same rows.
 */
export function optionRows(column: Pick<ColumnDef, "options">): Row[] {
  return (column.options ?? []).map((opt) => ({
    __key: opt.key,
    __label: opt.label,
    __value: optionValue(opt),
  }));
}

/**
 * A dropdown over the distinct values of `column` (`@ui.valueHelp.distinct`) in the table
 * `state`. `search(text)` puts the first `opts.limit` (default 100) values matching `text` into
 * `results` — `__value` / `__label` rows; the latest search wins. `more`: more values follow.
 */
export function createDistinctPicker(
  column: ColumnDef,
  state: Pick<ReactiveTableState, "valuePickers" | "textOptions">,
  opts: { limit?: number } = {},
) {
  const { limit = 100 } = opts;
  const results = shallowRef<Row[]>([]);
  const more = ref(false);
  const querying = ref(false);
  const queryError = shallowRef<Error | null>(null);
  let searches = 0;
  /** The text whose hits are listed. */
  let shownFor: string | undefined;

  async function search(text: string): Promise<void> {
    const mine = ++searches;
    querying.value = true;
    let page: PageResult<Row> | undefined;
    let error: Error | null = null;
    try {
      page = await learn(state.valuePickers.distinctPager(column)(text, 1, limit), {
        isOther: true,
      });
    } catch (err) {
      if (mine === searches && isByLoss(err) && text === shownFor) {
        // Without a connection the list stays for the text it is for.
        querying.value = false;
        return;
      }
      error = shownError(
        err instanceof Error ? err : new Error(String(err)),
        state.textOptions.value.t!,
      );
    }
    if (mine !== searches) return;
    shownFor = error ? undefined : text;
    results.value = page?.data ?? [];
    more.value = !!page && page.count > limit;
    queryError.value = error;
    querying.value = false;
  }

  return { results, more, querying, queryError, search };
}
