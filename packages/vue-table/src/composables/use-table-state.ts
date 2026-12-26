import {
  createMainActionListener,
  createStaticTableCore,
  createTableCore,
  logTableError,
  type CreateStaticTableStateOptions,
  type TableCoreOptions,
  type TableEnv,
  type TableOptions,
  type TableStateInternals,
} from "@atscript/ui-core/table";
import type { ClientLike } from "@atscript/db-client";
import type { TAsTypeComponents } from "@atscript/vue-form";
import { useAsTexts } from "@atscript/vue-form/locale";
import {
  getCurrentInstance,
  inject,
  onBeforeUnmount,
  onScopeDispose,
  provide,
  toValue,
  type Component,
  type MaybeRefOrGetter,
} from "vue";
import type {
  MainActionRequest,
  ReactiveTableState,
  TAsCellTypeComponents,
  TAsTableControls,
} from "../types";
import { useCellLocale } from "./use-cell-locale";

export type {
  BuildQueryOptions,
  CreateStaticTableStateOptions,
  QueryFn,
  TableModelRefs,
  TableSelectionOptions,
  TableStateInternals,
} from "@atscript/ui-core/table";

const TABLE_KEY = "__as_table";

/** What a second table over the same rows needs, such as that with the rows of a group. */
export interface TableSource extends Pick<
  TableOptions,
  "metaKey" | "displayColumns" | "alwaysSelected" | "weekStart" | "maxQueryLength" | "resolveHref"
> {
  url: string;
}

/** Everything provided by as-table-root to its subtree. */
export interface TableContext {
  state: ReactiveTableState;
  client: ClientLike;
  /** `undefined` for a table that is not one over a URL (`:rows`). */
  source?: TableSource;
  /**
   * The UI locale `client` asks the server in (its `/meta` entry's, see
   * `useTable`); `undefined` without one. What it serves belongs to this
   * locale.
   */
  locale?: string;
  /** Skin-slot overrides for table chrome (header cells, filter dialog, etc.). */
  controls: TAsTableControls;
  /** Cell-type → component dispatch map. */
  types?: TAsCellTypeComponents;
  /** Named cell-component overrides — looked up by `@ui.table.component "name"`. */
  components?: Record<string, Component>;
  /** Form-type → component dispatch map for the action-form dialog. */
  formTypes?: TAsTypeComponents;
  /** Named form-component overrides for the action-form dialog. */
  formComponents?: Record<string, Component>;
  /**
   * Hears of a dialog whose code could not be loaded.
   *
   * @internal
   */
  onNotLoaded?: (error: Error) => void;
}

export interface CreateTableStateOptions extends Omit<TableCoreOptions, "client"> {
  /** Data-layer client used for `client.pages` calls. */
  client: ClientLike;
}

/** The {@link TableEnv} of the calling component; the app-wide texts and the browser's locale outside one. */
export function useTableEnv(): TableEnv {
  const instance = getCurrentInstance();
  return {
    texts: useAsTexts(),
    cellLocale: instance ? useCellLocale() : undefined,
    removeIcon: "i-as-trash",
    onFunctionError(error, name) {
      // The one of now: an app may install it after the table is there.
      const handler = instance?.appContext.config.errorHandler;
      if (handler) handler(error, instance.proxy, `${name} of a table`);
      else logTableError(error, name);
    },
  };
}

export function createTableState(opts: CreateTableStateOptions): {
  state: ReactiveTableState;
  internals: TableStateInternals;
} {
  const table = createTableCore({ ...opts, client: () => opts.client }, useTableEnv());
  onScopeDispose(table.start());
  return { state: table.state, internals: table.internals };
}

/**
 * Build a `ReactiveTableState` backed by an in-memory row list. Used by the
 * enum value-help branch (`column.options`) where there's no client and no
 * metadata fetch — sorting/searching/pagination run locally against `rows`.
 */
export function createStaticTableState(opts: CreateStaticTableStateOptions): {
  state: ReactiveTableState;
  internals: TableStateInternals;
} {
  const table = createStaticTableCore(opts, useTableEnv());
  onScopeDispose(table.start());
  return { state: table.state, internals: table.internals };
}

/** Provide the full table context to the component subtree. */
export function provideTableContext(ctx: TableContext): void {
  provide(TABLE_KEY, ctx);
}

/** Inject the full table context (throws if used outside as-table-root). */
export function useTableContext(): TableContext {
  const ctx = inject<TableContext>(TABLE_KEY);
  if (!ctx) {
    throw new Error("[atscript-ui] useTableContext() called outside of <as-table-root>.");
  }
  return ctx;
}

/**
 * Inject the table context if present; return undefined when no
 * `<as-table-root>` ancestor provided one. Use from components that may mount
 * inside or outside a table subtree (`<AsTableBase>` in combobox/listbox modes,
 * external composables that probe for context).
 */
export function useTableContextOptional(): TableContext | undefined {
  // With a default: Vue warns "injection not found" without one.
  return inject<TableContext | undefined>(TABLE_KEY, undefined);
}

/**
 * Register `listener` as a main-action handler whenever `enabled` is truthy.
 * Reactive — toggling `enabled` registers / disposes live. Skipping
 * registration when `enabled` is false is what lets `handleNavKey` fall
 * back to `toggle-select` semantics; see `requestMainAction` early-return
 * gate. Callers detect "did the parent bind `@main-action`?" via
 * `useHasEmitListener("onMainAction")`.
 */
export function useRegisterMainActionListener(
  state: ReactiveTableState,
  listener: (req: MainActionRequest) => void,
  enabled: MaybeRefOrGetter<boolean>,
): void {
  onBeforeUnmount(createMainActionListener(state, listener, () => toValue(enabled)).start());
}
