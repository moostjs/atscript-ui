import type { ValueHelpInfo } from "@atscript/ui";
import { createValueHelpTable, type ValueHelpTableOptions } from "@atscript/ui-core/table";
import { onScopeDispose } from "vue";
import { provideTable, type UseTableOptions } from "./use-table";
import { useTableContextOptional, useTableEnv } from "./use-table-state";

/** Options of {@link useValueHelpTable}: the picker's scope and client, and the inner table's. */
export interface UseValueHelpTableOptions
  extends ValueHelpTableOptions, Pick<UseTableOptions, "provideContext"> {}

/**
 * The picker table over a binding's dictionary — the one the
 * stock filter field's dropdown, the filter dialog's value-help tab and a form
 * field's picker dialog list: an inner `useTable` over `info.url` whose row
 * value is the binding's `targetField`, scoped by `opts.scope().filter` (AND'd
 * into every query), selecting what every value-help read selects
 * (`valueHelpSelect`) and reading through the binding's `valueHelpSource`, so
 * its pages fill the texts of the dictionary's codes. `columns` — what it
 * lists (`valueHelpColumns`: `@ui.valueHelp.column`, else the dictionary's
 * fields minus the ones the scope pins).
 *
 * It does not query by itself: `open()` resolves the binding, waits for the
 * inner table's definition and clamps its columns to `columns`; then call
 * `state.query()`. A dropdown calls `search(text)` instead: the first
 * `opts.limit` rows matching `text` (the value-help search, in the scope)
 * into `state.results` — the latest search wins. A 4xx from the dictionary
 * declines its picker in the table around (`state.valuePickers.decline`):
 * `open()` / `resolve()` give `null`. Reads nothing during a server render
 * (`source` is `undefined`).
 */
export function useValueHelpTable(info: ValueHelpInfo, opts: UseValueHelpTableOptions = {}) {
  const picker = createValueHelpTable(info, opts, {
    ...useTableEnv(),
    // read before the inner table provides its own context
    host: useTableContextOptional()?.state,
  });
  onScopeDispose(picker.start());
  const { table, columns, resolve, open, search } = picker;
  provideTable(table.state, table.client(), {
    provideContext: opts.provideContext,
    locale: table.locale,
  });
  return { state: table.state, source: picker.source(), columns, resolve, open, search };
}
