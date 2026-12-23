import {
  DEV,
  VALUE_HELP_OPTIONS_CAP,
  valueHelpDropdown,
  valueHelpKey,
  type TFormEntryOptions,
  soleRow,
} from "@atscript/ui";
import { computed, type ComputedRef, type Unit } from "../reactivity";
import { createWatcher, startUnits } from "../units";
import type { FieldScope, MaybeFormHandle } from "./context";
import {
  createValueHelp,
  type UseAsValueHelpOptions,
  type ValueHelpEnvironment,
} from "./value-help";

/** The options of a field that lists its dictionary; started, they are read (`ValueHelp`). */
export interface ValueHelpOptionList extends Unit {
  /** The dictionary's rows as options (the current value first when no row holds it). */
  options: ComputedRef<TFormEntryOptions[]>;
  /** The dictionary has more rows than `VALUE_HELP_OPTIONS_CAP`: show the search picker. */
  overflow: ComputedRef<boolean>;
  /**
   * Commit a value of the list through the one pick path (`selectItem`, so
   * the binding's fills apply); an empty value clears, as the picker's "×" does.
   * A value several loaded rows hold is committed without fills, and what the
   * field's last pick filled is cleared (`commitValue`).
   */
  pick: (value: unknown) => void;
}

/** One dev-mode warning per binding (url + field). */
const warned = new Set<string>();

const isEmpty = (v: unknown) => v === undefined || v === null || v === "";

/**
 * Options of a `select` / `radio` field that lists its dictionary
 * (`listsDictionary`): one search of `VALUE_HELP_OPTIONS_CAP + 1`
 * rows in the binding's scope — the form's host values included, searched
 * again when they change, and again in a new locale — as `valueHelpDropdown`
 * lists them. A list longer than the cap sets `overflow` (and warns once in
 * development) until a search fits again.
 */
export function createValueHelpOptions(
  form: MaybeFormHandle,
  scope: FieldScope,
  opts: Pick<UseAsValueHelpOptions, "info" | "model" | "onBlur" | "hidden">,
  env: ValueHelpEnvironment,
): ValueHelpOptionList {
  const { info, model } = opts;
  const vh = createValueHelp(form, scope, { ...opts, limit: VALUE_HELP_OPTIONS_CAP + 1 }, env);
  /** The dictionary's options; `undefined` past the cap. */
  const listed = computed(() =>
    vh.resolved.value ? valueHelpDropdown(vh.results.value, vh.resolved.value, info) : [],
  );
  const overflow = computed(() => listed.value === undefined);

  // Every read decides: a list narrowed by a host value that fits again is a dropdown again.
  const warning = createWatcher(overflow, (over) => {
    const key = valueHelpKey(info);
    if (over && DEV && !warned.has(key)) {
      warned.add(key);
      console.warn(
        `[atscript-ui] The dictionary at ${info.url} has more than ${VALUE_HELP_OPTIONS_CAP} values for a dropdown: the field shows the search picker instead.`,
      );
    }
  });

  const options = computed<TFormEntryOptions[]>(() => {
    const list = listed.value ?? [];
    // A value the scope no longer lists stays (and shows) until it is changed.
    const current = model.value;
    const rows = vh.results.value;
    if (isEmpty(current) || rows.some((row) => row[info.targetField] === current)) return list;
    const key = String(current as string | number | boolean);
    return [{ key, label: key, value: current as string | number | boolean }, ...list];
  });

  function pick(value: unknown) {
    if (isEmpty(value)) {
      vh.clear(value);
      return;
    }
    // An option is a value, not a row: when several rows hold it (a dictionary keyed by
    // more fields), the value is committed without fills rather than from a guessed row,
    // and the previous pick's fills are cleared rather than left next to it.
    const row = soleRow(vh.results.value, info.targetField, value);
    if (row) vh.selectItem(row);
    else vh.commitValue(value);
  }

  return { options, overflow, pick, start: () => startUnits([vh, warning]) };
}
