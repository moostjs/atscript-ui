import { codeOf, moveInList, soleRow, valueHelpRowText, type ValueHelpInfo } from "@atscript/ui";
import {
  computed,
  ref,
  shallowRef,
  watch,
  type ComputedRef,
  type Ref,
  type Unit,
  type WritableComputedRef,
} from "../reactivity";
import type { FieldScope, MaybeFormHandle } from "./context";
import { enterInOpenList, isQuietFocus } from "./focus";
import { createValueHelp, type ValueHelp, type ValueHelpEnvironment } from "./value-help";

type Row = Record<string, unknown>;

/** What a reference picker reads: the props of its field (reactive ones are followed). */
export interface RefPickerProps {
  /** The binding; without one there is nothing to pick from (`fallback`). */
  valueHelp?: ValueHelpInfo;
  model: { value: unknown };
  onBlur: () => void;
  /** The value as text. */
  displayText: () => string;
  disabled?: boolean;
  readonly?: boolean;
  /** What "×" writes. */
  emptiedValue?: unknown;
}

/** The state of a reference picker: its rows, its input's text and its picks. */
export interface RefPicker extends Unit {
  /** The dictionary behind it; `undefined` without a binding. */
  help: ValueHelp | undefined;
  /** Whether the list is open; one that is read-only or disabled closes it. */
  open: WritableComputedRef<boolean>;
  /** A plain text input takes its place: no binding, or its dictionary cannot be read. */
  fallback: ComputedRef<boolean>;
  /** The dictionary is known, so the picker can show. */
  ready: ComputedRef<boolean>;
  /** The key ({@link rowKey}) of the row the list marks as selected. */
  selectedKey: ComputedRef<string | undefined>;
  /** A key per row: the committed value may repeat. */
  rowKey: (row: Row) => string;
  /** The value a row commits, with the key fields that tell apart rows holding the same one. */
  rowCode: (row: Row) => string;
  rowText: (row: Row) => ReturnType<typeof valueHelpRowText>;
  /** Commits a row the user picked: every pick goes through it. */
  pickRow: (row: Row) => void;
  /** The input's text. */
  inputText: Ref<string>;
  /** What the input shows for the field's value: its text, or while focused the code to search from. */
  valueText: () => string;
  /** The user typed `text`: searches for it. */
  onType: (text: string) => void;
  /**
   * The list is open, and the user has not typed or moved in it yet: it marks the selected row,
   * and none when that is not in the list. The first one is no choice of the user's.
   */
  untouched: ComputedRef<boolean>;
  /** The pointer moved over a row, which marks it. */
  onMove: () => void;
  /**
   * For the `keydown` of the input, in the capture phase, so before the list gets it. Enter in the
   * open list never submits the form. It picks the marked row only when the rows are those of the
   * typed text; before that it searches for the text at once, and the user picks from what comes.
   * In an {@link untouched} list it closes the one that marks the selected row, and changes nothing.
   */
  onKeydown: (event: KeyboardEvent) => void;
  /** Opens the list, unless the focus is a quiet one (`focusQuietly`). */
  onFocus: () => void;
  onBlur: () => void;
  /** Whether there is something for "×" to clear. */
  showClear: ComputedRef<boolean>;
  /**
   * Empties the field (`emptiedValue`), the search, and what the last pick filled. An open list
   * is {@link untouched} again.
   */
  clear: () => void;
  /** Closes the list and puts the value's text back into the input. */
  close: () => void;
}

/** The reference picker of the field at `scope`; the list's highlight and popup are the renderer's. */
export function createRefPicker(
  form: MaybeFormHandle,
  scope: FieldScope,
  props: RefPickerProps,
  env: ValueHelpEnvironment,
): RefPicker {
  const info = props.valueHelp;
  const locked = () => !!props.readonly || !!props.disabled;
  const listOpen = ref(false);
  const open = computed({
    get: () => listOpen.value && !locked(),
    set: (v) => {
      listOpen.value = v && !locked();
    },
  });

  const help = info
    ? createValueHelp(
        form,
        scope,
        {
          info,
          model: props.model,
          onBlur: () => props.onBlur(),
          open: listOpen,
          readonly: () => !!props.readonly,
        },
        env,
      )
    : undefined;

  // The row handed over by the item picked, never looked up by value: values may repeat (a
  // dictionary keyed by more fields than the committed one). So a pick of another row holding the
  // value the field already holds is a pick too.
  const pickedRow = shallowRef<Row>();
  function pickRow(row: Row) {
    pickedRow.value = row;
    help?.selectItem(row);
  }

  const primaryKeys = computed(() => help?.resolved.value?.primaryKeys ?? []);
  function rowKey(row: Row): string {
    const keys = primaryKeys.value;
    return keys.length > 0
      ? keys.map((k) => String(row[k])).join("\u0000")
      : String(row[info!.targetField]);
  }
  // `@ui.valueHelp.column` key members other than the committed field.
  const keyColumns = computed(() =>
    (info?.columns ?? []).filter((c) => c !== info?.targetField && primaryKeys.value.includes(c)),
  );
  function rowCode(row: Row): string {
    const parts = [row[info!.targetField], ...keyColumns.value.map((c) => row[c])];
    return parts.filter((v) => v !== undefined && v !== null && v !== "").join(" · ");
  }
  const rowText = (row: Row) => valueHelpRowText(help!.resolved.value!, row);

  // The selected row is the one picked while the field still holds its value, else the one loaded
  // row holding the value (a value loaded with the record). Once a search is typed during this
  // open, and while the value is unchanged, it stays as it was — also while the typed search
  // narrows the rows or is cleared again: a changed key would make the combobox put the value's
  // text back over the typed one. Before that, rows arriving (the first search, a search at open)
  // mark the row.
  let shownKey: string | undefined;
  let shownFor: unknown;
  const searchedThisOpen = ref(false);
  const selectedKey = computed(() => {
    if (!info) return undefined;
    const value = props.model.value;
    const picked = pickedRow.value;
    if (picked && Object.is(picked[info.targetField], value)) {
      shownFor = value;
      return (shownKey = rowKey(picked));
    }
    if (searchedThisOpen.value && Object.is(shownFor, value)) return shownKey;
    shownFor = value;
    const row = soleRow(help?.results.value ?? [], info.targetField, value);
    return (shownKey = row ? rowKey(row) : undefined);
  });

  // While the field is not being edited (or is read-only) the input shows the value as text — a
  // code with its text (`displayText`); focused, the code alone, to search from (a `0` code too).
  const inputText = ref("");
  const focused = ref(false);
  function valueText(): string {
    if (props.readonly || !focused.value) return props.displayText();
    return codeOf(props.model.value) ?? "";
  }
  function showValue() {
    inputText.value = valueText();
  }

  function onFocus() {
    focused.value = true;
    if (!props.readonly) showValue();
    if (!isQuietFocus()) open.value = true;
  }
  function onBlur() {
    focused.value = false;
    // an open list puts the text back as it closes
    if (!listOpen.value) showValue();
    props.onBlur();
  }
  function onType(text: string) {
    if (!help) return;
    help.searchText.value = text;
    searchedThisOpen.value = true;
  }

  const moved = ref(false);
  const untouched = computed(() => open.value && !searchedThisOpen.value && !moved.value);
  function onMove() {
    moved.value = true;
  }

  function onKeydown(event: KeyboardEvent) {
    if (!help) return;
    const rows = help.searching.value ? [] : help.results.value;
    if (open.value && moveInList(event.key, 0, rows.length) !== undefined) onMove();
    if (!enterInOpenList(event, { open: open.value, pending: help.pending.value })) return;
    if (untouched.value && rows.some((row) => rowKey(row) === selectedKey.value)) {
      event.stopPropagation();
      open.value = false;
    } else help.searchNow();
  }

  const showClear = computed(() => {
    if (props.disabled || props.readonly || !help) return false;
    const v = props.model.value;
    return help.searchText.value !== "" || (v != null && v !== props.emptiedValue);
  });
  function clear() {
    // What was typed or marked is over with the value: the next Enter is not for it.
    searchedThisOpen.value = false;
    moved.value = false;
    inputText.value = "";
    help?.clear(props.emptiedValue);
  }

  const fallback = computed(() => !help || help.status.value === "error");
  const ready = computed(
    () => !fallback.value && help?.status.value !== "loading" && !!help?.resolved.value,
  );

  function start(): () => void {
    const stops = help ? [help.start()] : [];
    stops.push(
      // The text arriving (a dictionary text, a sibling) shows at once while the field is idle.
      watch(
        () => props.displayText(),
        () => {
          if (!focused.value && !listOpen.value) showValue();
        },
      ),
      // A value committed while the list is closed (a pick from another picker, a fill) shows at once.
      watch(
        () => props.model.value,
        () => {
          if (!listOpen.value) showValue();
        },
      ),
      watch(locked, (isLocked) => {
        if (isLocked) listOpen.value = false;
      }),
      // The list closing puts the value's text back into the input: the typed search is gone, so
      // it no longer counts as something to clear.
      watch(listOpen, (isOpen) => {
        if (isOpen) return;
        searchedThisOpen.value = false;
        moved.value = false;
        if (help) help.searchText.value = "";
      }),
    );
    // The first text, and what changed since the last stop.
    if (typeof window !== "undefined" && !focused.value && !listOpen.value) showValue();
    return () => {
      for (const stop of stops) stop();
    };
  }

  return {
    help,
    open,
    fallback,
    ready,
    selectedKey,
    rowKey,
    rowCode,
    rowText,
    pickRow,
    inputText,
    valueText,
    onType,
    untouched,
    onMove,
    onKeydown,
    onFocus,
    onBlur,
    showClear,
    clear,
    close() {
      open.value = false;
      showValue();
    },
    start,
  };
}
