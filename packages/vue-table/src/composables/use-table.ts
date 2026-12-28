import { resetMetaCache } from "@atscript/ui";
import { outsideTaps } from "@atscript/ui-core/form";
import { createTable, type TableOptions } from "@atscript/ui-core/table";
import type { TAsTypeComponents } from "@atscript/vue-form";
import type { ClientLike } from "@atscript/db-client";
import { getCurrentInstance, onScopeDispose, toValue, type Component } from "vue";
import type { ReactiveTableState, TAsCellTypeComponents, TAsTableControls } from "../types";
import { injectPresetsApp } from "./as-presets-app";
import { useMountedUnit } from "./use-mounted-unit";
import { provideTableContext, useTableEnv, type TableContext } from "./use-table-state";

/** Thin alias over `resetMetaCache` — retained so existing test code keeps working. */
export function clearTableCache() {
  resetMetaCache();
}

/**
 * Public composable options. Flat shape for Vue-template ergonomics
 * (`<AsTableRoot :limit="50">`). Internally translated into the grouped
 * `TableCoreOptions` before reaching `createTableCore`.
 *
 * The data-engine `client` is resolved internally from the URL via
 * `getMetaEntry`; callers don't and can't pass it.
 */
export interface UseTableOptions extends TableOptions {
  /** Skin-slot overrides for table chrome (header cells, filter dialog, column menu, etc.). */
  controls?: TAsTableControls;
  /** Cell-type → component dispatch map. Use {@link createDefaultCellTypes} to seed defaults. */
  types?: TAsCellTypeComponents;
  /** Named cell-component overrides — looked up by `@ui.table.component "name"`. */
  components?: Record<string, Component>;
  /**
   * Form-type → component dispatch map for the action-form dialog. Defaults to
   * `createDefaultTypes()` from `@atscript/vue-form`.
   */
  formTypes?: TAsTypeComponents;
  /** Named form-component overrides for the action-form dialog. */
  formComponents?: Record<string, Component>;
  /** Whether to provide table context to the subtree (default: true). */
  provideContext?: boolean;
  /**
   * Hears of a dialog whose code could not be loaded: `<AsTableRoot>` tells of it as `@error`.
   *
   * @internal
   */
  onNotLoaded?: (error: Error) => void;
}

/**
 * Publishes a table to the subtree, unless `provideContext` is off. One place, so the local
 * (`:rows`) path in `<AsTableRoot>`, `useTable` and a value-help table cannot drift on which
 * keys get provided.
 */
export function provideTable(
  state: ReactiveTableState,
  client: ClientLike,
  opts?: Pick<
    UseTableOptions,
    "provideContext" | "controls" | "types" | "components" | "formTypes" | "formComponents"
  > &
    Pick<TableContext, "locale" | "source" | "onNotLoaded">,
): void {
  if (opts?.provideContext === false) return;
  // Its menus, lists and dialogs close by a tap beside them, also in WebKit.
  if (getCurrentInstance()) useMountedUnit(outsideTaps);
  provideTableContext({
    state,
    client,
    locale: opts?.locale,
    source: opts?.source,
    controls: opts?.controls ?? {},
    types: opts?.types,
    components: opts?.components,
    formTypes: opts?.formTypes,
    formComponents: opts?.formComponents,
    onNotLoaded: opts?.onNotLoaded,
  });
}

/**
 * Main entry composable for table setup.
 *
 * @param url — Table endpoint URL (e.g. "/db/tables/products")
 */
export function useTable(url: string, opts?: UseTableOptions): ReactiveTableState {
  const preset = toValue(opts?.preset);
  const table = createTable(url, opts, {
    ...useTableEnv(),
    presetsApp: preset && injectPresetsApp(preset.app),
  });
  onScopeDispose(table.start());
  provideTable(table.state, table.client(), {
    ...opts,
    locale: table.locale,
    source: {
      url,
      metaKey: opts?.metaKey,
      displayColumns: opts?.displayColumns,
      alwaysSelected: opts?.alwaysSelected,
      weekStart: opts?.weekStart,
      maxQueryLength: opts?.maxQueryLength,
      resolveHref: opts?.resolveHref,
    },
  });
  return table.state;
}
