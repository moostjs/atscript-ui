import { type ReactNode } from "react";
import { Dialog, Tabs } from "radix-ui";
import { useAsLocale } from "@atscript/react-form/locale";
import type { ConfigSummary } from "@atscript/ui-core/table";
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

/** The settings of the table: its groups, its columns, its filter fields, how it is sorted. */
export function AsConfigDialog() {
  const open = useTableState((state) => state.configDialogOpen);
  const table = useTableContext();
  const tabs = useAsConfigTabs();
  /** The tab of the groups has a search only below what is chosen: there the focus stays. */
  const findSearch = (content: HTMLElement) =>
    table.getState().configTab === "groups"
      ? null
      : content.querySelector<HTMLElement>(
          "[role='tabpanel']:not([hidden]) .as-orderable-list-search",
        );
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
  const { tab, tabs, columns, filters, sorters, grouping, summary, localPaths } = draft;
  const { fieldsSelector: Fields, sortersConfig: Sorters } = useAsControls({
    fieldsSelector: FieldsSelector,
    sortersConfig: SortersConfig,
  });
  const allColumns = useTableState((state) => state.allColumns);
  const sortableColumns = useTableState((state) => state.sortableColumns);
  const forceSorters = useTableState((state) => state.forceSorters);
  const applied = useTableState((state) => state.filters);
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
          {grouping && tabs.includes("groups") && (
            <Tab value="groups" active={tab} icon="i-as-grouping">
              {t("UI_GROUP_SETTINGS")}
            </Tab>
          )}
          {tabs.includes("columns") && (
            <Tab value="columns" active={tab} icon="i-as-columns" count={columns.length}>
              {t("UI_TABLE_COLUMNS")}
            </Tab>
          )}
          {tabs.includes("filters") && (
            <Tab value="filters" active={tab} icon="i-as-filter" count={filters.length}>
              {t("UI_TABLE_FILTERS")}
            </Tab>
          )}
          {tabs.includes("sorters") && (
            <Tab value="sorters" active={tab} icon="i-as-sorters" count={sorters.length}>
              {t("UI_TABLE_SORTERS")}
            </Tab>
          )}
        </Tabs.List>
        {grouping && (
          <Tabs.Content value="groups" className="as-config-tab-content">
            <Groups draft={draft} grouping={grouping} />
          </Tabs.Content>
        )}
        <Tabs.Content value="columns" className="as-config-tab-content">
          <Fields
            label={t("UI_TABLE_COLUMNS")}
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
            label={t("UI_TABLE_FILTERS")}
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
      {summary && <Summary {...summary} />}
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

function Summary({ text, hint, count, total }: ConfigSummary) {
  const { t } = useAsLocale();
  const [before, number, after] = textAround(t, text, "count", { count, total });
  return (
    <div className="as-config-tab-summary">
      <span className="as-config-tab-summary-count">
        {before}
        {number && <span className="as-config-tab-summary-count-num">{number}</span>}
        {after}
      </span>
      <span className="as-config-tab-summary-hint">{t(hint)}</span>
    </div>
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
  count?: number;
  children: ReactNode;
}

function Tab({ value, active, icon, count, children }: TabProps) {
  return (
    <Tabs.Trigger value={value} className="as-config-tab-trigger">
      <span className={cx("as-config-tab-icon", icon)} aria-hidden="true" />
      {children}
      {count !== undefined && (
        <>
          {" "}
          <span
            className={cx("as-config-tab-count", value === active && "as-config-tab-count-active")}
          >
            {count}
          </span>
        </>
      )}
    </Tabs.Trigger>
  );
}
