import type { ClientFactory, ResolvedValueHelp, ValueHelpInfo, ValueHelpScope } from "@atscript/ui";
import {
  createRefPicker,
  createValueHelp,
  type FieldScope,
  type MaybeFormHandle,
  type UseAsValueHelpReturn as CoreValueHelp,
  type UseAsValueHelpStatus,
} from "@atscript/ui-core/form";
import { computed, type Ref } from "@atscript/ui-core/reactivity";
import type { AsComponentProps } from "../components/types";
import { useMaybeFormContext, useMaybeFormPosition } from "./context";
import { useAsUnitTexts } from "./use-as-locale";
import { useSame } from "./same";
import { useFieldUnit, type ValueProps } from "./use-live-field";
import { useTracked } from "./use-tracked";

/** The form around the caller and what its pickers read their dictionaries with. */
function useValueHelpContext(): {
  form: MaybeFormHandle;
  scope: FieldScope;
  env: { texts: ReturnType<typeof useAsUnitTexts>; clientFactory?: ClientFactory };
} {
  const texts = useAsUnitTexts();
  const clientFactory = useMaybeFormContext()?.clientFactory;
  return { ...useMaybeFormPosition(), env: { texts, clientFactory } };
}

export interface UseAsValueHelpOptions extends ValueProps<unknown> {
  /** The dictionary the field picks from: `valueHelp` of the component's props. */
  info: ValueHelpInfo;
  /** Called after a pick: validates the field. */
  onBlur?: (() => void) | undefined;
  /**
   * Whether the list shows. When the filter follows another field that changed, an open list
   * searches again at once, a closed one when it opens. Left out: always open.
   */
  open?: boolean | undefined;
  /** How many rows a search asks for. Default 20. Read once. */
  limit?: number | undefined;
  /** A read-only field asks for no rows. */
  readonly?: boolean | undefined;
}

export interface UseAsValueHelpReturn extends Pick<
  CoreValueHelp,
  "selectItem" | "clear" | "commitValue"
> {
  /** `"loading"` until the dictionary has said what it offers. */
  status: UseAsValueHelpStatus;
  /** What the dictionary offers: its keys, its label and description fields. */
  resolved: ResolvedValueHelp | null;
  searchText: string;
  /** Searches for a text, after the typing has paused. */
  search: (text: string) => void;
  results: readonly Record<string, unknown>[];
  searching: boolean;
  /** Whether `results` are not those of `searchText` yet: a search is due or runs. */
  pending: boolean;
  /** The last search was not answered, so `results` are empty; `true` until one is. */
  failed: boolean;
  /** It has `failed` because nothing has answered: there is no connection. */
  isOffline: boolean;
  /** Searches for `searchText` at once, when `pending` and no search runs, or when it `failed`. */
  searchNow: () => void;
  /** What the search is narrowed to, by the binding and the form's values. */
  scope: ValueHelpScope;
}

/**
 * The dictionary a reference field picks from, without a list: it searches, and a pick writes the
 * field and the others the binding fills. `useAsRefPicker` has the state of our picker on top.
 */
export function useAsValueHelp(options: UseAsValueHelpOptions): UseAsValueHelpReturn {
  const { form, scope, env } = useValueHelpContext();
  const info = useSame(options.info);
  const unit = useFieldUnit(
    (live) => {
      const help = createValueHelp(
        form,
        scope,
        {
          info,
          model: live.model,
          onBlur: () => live.onBlur?.(),
          open: options.open === undefined ? undefined : liveRef(() => !!live.open),
          limit: options.limit,
          readonly: () => !!live.readonly,
        },
        env,
      );
      return {
        help,
        shown: computed(() => ({
          status: help.status.value,
          resolved: help.resolved.value,
          searchText: help.searchText.value,
          results: help.results.value,
          searching: help.searching.value,
          pending: help.pending.value,
          failed: help.failed.value,
          isOffline: help.isOffline.value,
          scope: help.scope.value,
        })),
        search: (text: string) => {
          help.searchText.value = text;
        },
        start: () => help.start(),
      };
    },
    options,
    [info, form, scope],
  );
  const { selectItem, clear, commitValue, searchNow } = unit.help;
  return {
    ...useTracked(unit.shown),
    search: unit.search,
    searchNow,
    selectItem,
    clear,
    commitValue,
  };
}

/** The core only reads it. */
const liveRef = (read: () => boolean) => computed(read) as unknown as Ref<boolean>;

/** A row of a dictionary, as a list shows it. */
export interface AsRefPickerRow {
  /** Unique: several rows may hold the same value. */
  key: string;
  /** The value it writes, with what tells it apart from others that write the same. */
  code: string;
  label: string | undefined;
  description: string | undefined;
  /** The row itself, for {@link UseAsRefPickerReturn.selectItem}. */
  row: Record<string, unknown>;
}

export type UseAsRefPickerOptions = Pick<
  AsComponentProps,
  | "value"
  | "onChange"
  | "onBlur"
  | "displayText"
  | "valueHelp"
  | "disabled"
  | "readonly"
  | "emptiedValue"
>;

export interface UseAsRefPickerReturn {
  /** `"none"`: there is no dictionary, or it cannot be read; a text input takes the picker's place. */
  status: "loading" | "ready" | "none";
  isOpen: boolean;
  /** Opens the list, unless the field is read-only. */
  setOpen: (open: boolean) => void;
  rows: readonly AsRefPickerRow[];
  searching: boolean;
  /** Whether `rows` are not those of the typed text yet: a search is due or runs. */
  pending: boolean;
  /** The last search was not answered, so there are no `rows`; `true` until one is. */
  failed: boolean;
  /** It has `failed` because nothing has answered: there is no connection. */
  isOffline: boolean;
  /** Searches for the typed text at once, when `pending` and no search runs, or when it `failed`. */
  searchNow: () => void;
  /** The key of the row the field holds. */
  selectedKey: string | undefined;
  /** The input's text: the value's, or what is typed to search. */
  inputText: string;
  /** The user typed: opens the list and searches. */
  type: (text: string) => void;
  /** What was typed; empty once the list closed. */
  searchText: string;
  /** What the search is narrowed to, by the binding and the form's values. */
  scope: ValueHelpScope;
  /** The form's own client factory, when it has one. */
  clientFactory: ClientFactory | undefined;
  onFocus: () => void;
  onBlur: () => void;
  /** Writes a row's value and the fields the binding fills from it. */
  selectItem: (row: Record<string, unknown>) => void;
  /** Whether there is something to clear. */
  canClear: boolean;
  /** Empties the field, the search, and what the last pick filled. */
  clear: () => void;
}

const NO_SCOPE: ValueHelpScope = {} as ValueHelpScope;

/** The state of a reference field: its dictionary, its list and the text of its input. Takes the props of the field's component. */
export function useAsRefPicker(options: UseAsRefPickerOptions): UseAsRefPickerReturn {
  const { form, scope, env } = useValueHelpContext();
  const valueHelp = useSame(options.valueHelp);
  const unit = useFieldUnit(
    (live) => {
      const picker = createRefPicker(form, scope, live, env);
      const { help } = picker;
      const rows = computed(() =>
        help && picker.ready.value
          ? help.results.value.map((row): AsRefPickerRow => {
              const { label, descr } = picker.rowText(row);
              return {
                key: picker.rowKey(row),
                code: picker.rowCode(row),
                label,
                description: descr,
                row,
              };
            })
          : [],
      );
      return {
        picker,
        shown: computed(() => ({
          status: picker.fallback.value
            ? ("none" as const)
            : picker.ready.value
              ? ("ready" as const)
              : ("loading" as const),
          isOpen: picker.open.value,
          rows: rows.value,
          searching: !!help?.searching.value,
          pending: !!help?.pending.value,
          failed: !!help?.failed.value,
          isOffline: !!help?.isOffline.value,
          selectedKey: picker.selectedKey.value,
          inputText: picker.inputText.value,
          searchText: help?.searchText.value ?? "",
          scope: help?.scope.value ?? NO_SCOPE,
          canClear: picker.showClear.value,
        })),
        setOpen: (open: boolean) => {
          if (open) picker.open.value = true;
          else picker.close();
        },
        type: (text: string) => {
          picker.inputText.value = text;
          picker.open.value = true;
          picker.onType(text);
        },
        searchNow: () => help?.searchNow(),
        start: () => picker.start(),
      };
    },
    { ...options, valueHelp },
    [valueHelp, form, scope],
  );
  const { picker, setOpen, type, searchNow } = unit;
  return {
    ...useTracked(unit.shown),
    clientFactory: env.clientFactory,
    setOpen,
    type,
    searchNow,
    onFocus: picker.onFocus,
    onBlur: picker.onBlur,
    selectItem: picker.pickRow,
    clear: picker.clear,
  };
}
