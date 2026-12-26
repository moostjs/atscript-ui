import { type ReactNode } from "react";
import { Dialog, Tabs } from "radix-ui";
import { useAsLocale } from "@atscript/react-form/locale";
import { textAround, type ConfigTab, type TableGrouping } from "@atscript/ui-table";
import { cx } from "../../class-names";
import {
  goToTab,
  useAsConfigDialog,
  useAsConfigTabs,
  useAsControls,
  useAsNotLoaded,
  useAsTableMaps,
  useTableContext,
  useTableState,
  type UseAsConfigDialogReturn,
} from "../../hooks";
import { AsDialog, CloseButton, focusSoon } from "../internal/as-dialog";
import { FieldsSelector } from "../internal/fields-selector";
import { lazyPart } from "../internal/lazy-part";
import { SortersConfig } from "../internal/sorters-config";
import type { AsGroupingConfigProps } from "../types";

const GroupingConfig = lazyPart(
  async () => (await import("../internal/grouping-config")).GroupingConfig,
);

const findSearch = (content: HTMLElement) =>
  content.querySelector<HTMLElement>("[role='tabpanel']:not([hidden]) .as-orderable-list-search");

/** The settings of the table: its groups, its columns, its filter fields, how it is sorted. */
export function AsConfigDialog() {
  const open = useTableState((state) => state.configDialogOpen);
  const table = useTableContext();
  const tabs = useAsConfigTabs();
  return (
    <AsDialog
      open={open}
      onClose={() => table.set({ configDialogOpen: false })}
      overlayClassName="as-config-dialog-overlay"
      className="as-config-dialog-content"
      firstFocus={findSearch}
      onKeyDown={(event) => {
        const went = goToTab(event, tabs, (configTab) => table.set({ configTab }));
        if (went) focusSoon(event.currentTarget, findSearch);
      }}
    >
      <Settings />
    </AsDialog>
  );
}

function Settings() {
  const { t } = useAsLocale();
  const draft = useAsConfigDialog();
  const { tab, columns, filters, sorters, grouping, summary, localPaths } = draft;
  const { fieldsSelector: Fields, sortersConfig: Sorters } = useAsControls({
    fieldsSelector: FieldsSelector,
    sortersConfig: SortersConfig,
  });
  const allColumns = useTableState((state) => state.allColumns);
  const sortableColumns = useTableState((state) => state.sortableColumns);
  const forceSorters = useTableState((state) => state.forceSorters);
  const applied = useTableState((state) => state.filters);
  const [before, count, after] = textAround(t, summary.text, "count", {
    count: summary.count,
    total: summary.total,
  });
  return (
    <>
      <div className="as-config-dialog-header">
        <Dialog.Title className="as-config-dialog-title">{t("UI_TABLE_SETTINGS")}</Dialog.Title>
        <Dialog.Description className="as-sr-only">
          {t("UI_TABLE_SETTINGS_DESCRIPTION")}
        </Dialog.Description>
        <CloseButton className="as-config-dialog-close" />
      </div>
      <Tabs.Root
        value={tab}
        onValueChange={(next) => draft.setTab(next as ConfigTab)}
        className="as-config-dialog-tabs"
      >
        <Tabs.List className="as-config-tabs-list">
          {grouping && (
            <Tab value="groups" active={tab} icon="i-as-grouping" count={grouping.by.length}>
              {t("UI_TABLE_GROUPS")}
            </Tab>
          )}
          <Tab value="columns" active={tab} icon="i-as-columns" count={columns.length}>
            {t("UI_TABLE_COLUMNS")}
          </Tab>
          <Tab value="filters" active={tab} icon="i-as-filter" count={filters.length}>
            {t("UI_TABLE_FILTERS")}
          </Tab>
          <Tab value="sorters" active={tab} icon="i-as-sorters" count={sorters.length}>
            {t("UI_TABLE_SORTERS")}
          </Tab>
        </Tabs.List>
        {grouping && (
          <Tabs.Content value="groups" className="as-config-tab-content">
            <Groups draft={draft} grouping={grouping} />
          </Tabs.Content>
        )}
        <Tabs.Content value="columns" className="as-config-tab-content">
          <Fields
            columns={allColumns}
            value={columns}
            onChange={(next) => draft.set({ columns: next })}
            renderLabel={({ label, value }) => (
              <span className="as-config-field-label-wrap">
                <span className="as-config-field-label-text">{label}</span>
                {localPaths.has(value) && (
                  <span className="as-config-field-hint">{t("UI_TABLE_CLIENT_SORTER")}</span>
                )}
              </span>
            )}
          />
        </Tabs.Content>
        <Tabs.Content value="filters" className="as-config-tab-content">
          <Fields
            columns={draft.filterableColumns}
            value={filters}
            onChange={(next) => draft.set({ filters: next })}
            renderLabel={({ label, value }) => {
              const conditions = applied[value]?.length ?? 0;
              return (
                <span className="as-config-field-label-wrap">
                  <span className="as-config-field-label-text">{label}</span>
                  {conditions > 0 && <span className="as-config-field-count">{conditions}</span>}
                </span>
              );
            }}
          />
        </Tabs.Content>
        <Tabs.Content value="sorters" className="as-config-tab-content">
          <Sorters
            columns={sortableColumns}
            forceSorters={forceSorters}
            value={sorters}
            onChange={(next) => draft.set({ sorters: next })}
          />
        </Tabs.Content>
      </Tabs.Root>
      <div className="as-config-tab-summary">
        <span className="as-config-tab-summary-count">
          {before}
          {count && <span className="as-config-tab-summary-count-num">{count}</span>}
          {after}
        </span>
        <span className="as-config-tab-summary-hint">{t(summary.hint)}</span>
      </div>
      <div className="as-config-dialog-footer">
        {tab === "sorters" && sorters.length > 0 && (
          <button
            type="button"
            className="as-filter-btn-ghost"
            onClick={() => draft.set({ sorters: [] })}
          >
            {t("UI_CLEAR_ALL")}
          </button>
        )}
        <div className="as-filter-dialog-footer-right">
          <button type="button" className="as-filter-btn" onClick={draft.cancel}>
            {t("UI_CANCEL")}
          </button>
          <button type="button" className="as-filter-btn-apply" onClick={draft.apply}>
            {t("UI_APPLY")}
          </button>
        </div>
      </div>
    </>
  );
}

interface GroupsProps {
  draft: UseAsConfigDialogReturn;
  grouping: TableGrouping;
}

function Groups({ draft, grouping }: GroupsProps) {
  const notLoaded = useAsNotLoaded();
  const { groupingConfig: Own } = useAsTableMaps().controls ?? {};
  const props: AsGroupingConfigProps = {
    value: grouping,
    onChange: (next) => draft.set({ grouping: next }),
    part: draft.groupingPart,
    onPartChange: (part) => draft.set({ groupingPart: part }),
  };
  if (Own) return <Own {...props} />;
  return (
    <GroupingConfig
      {...props}
      onFailed={(error) => {
        draft.cancel();
        notLoaded(error);
      }}
    />
  );
}

interface TabProps {
  value: ConfigTab;
  active: ConfigTab;
  icon: string;
  count: number;
  children: ReactNode;
}

function Tab({ value, active, icon, count, children }: TabProps) {
  return (
    <Tabs.Trigger value={value} className="as-config-tab-trigger">
      <span className={cx("as-config-tab-icon", icon)} aria-hidden="true" />
      {children}{" "}
      <span className={cx("as-config-tab-count", value === active && "as-config-tab-count-active")}>
        {count}
      </span>
    </Tabs.Trigger>
  );
}
