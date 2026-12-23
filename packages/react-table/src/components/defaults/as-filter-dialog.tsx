import { useLayoutEffect, useRef, type ReactNode, type RefObject } from "react";
import { Dialog, Tabs } from "radix-ui";
import { useAsLocale } from "@atscript/react-form/locale";
import { textAround } from "@atscript/ui-table";
import { cx } from "../../class-names";
import {
  goToTab,
  useAsControls,
  useAsFilterDialog,
  useAsValuePicker,
  useTableContext,
  useTableState,
} from "../../hooks";
import { AsDialog, CloseButton } from "../internal/as-dialog";
import { FilterConditions } from "../internal/filter-conditions";
import { FilterValueHelp } from "../internal/filter-value-help";

type Draft = ReturnType<typeof useAsFilterDialog>;

const TABS = ["value-help", "conditions"] as const;

/** The search of the values, else their rows, else the first input. */
function firstFocus(content: HTMLElement | null): HTMLElement | null | undefined {
  const scope = content?.querySelector<HTMLElement>("[role='tabpanel']:not([hidden])") ?? content;
  return (
    scope?.querySelector<HTMLElement>(".as-filter-value-help-search") ??
    scope?.querySelector<HTMLElement>("tbody[tabindex='0']") ??
    scope?.querySelector<HTMLElement>("input, select, textarea, [tabindex]:not([tabindex='-1'])")
  );
}

/** Edits the filter of one column: values to pick, and conditions. */
export function AsFilterDialog() {
  const column = useTableState((state) => state.filterDialogColumn);
  const table = useTableContext();
  const body = useRef<HTMLDivElement>(null);
  const draft = useRef<Draft>(null);
  const { mode } = useAsValuePicker(column);
  const focus = () => firstFocus(body.current);
  return (
    <AsDialog
      open={column !== null}
      onClose={table.closeFilterDialog}
      overlayClassName="as-filter-dialog-overlay"
      className={cx("as-filter-dialog-content", mode && "as-filter-dialog-has-value-help")}
      firstFocus={focus}
      onKeyDown={(event) => {
        const went = goToTab(
          event,
          TABS,
          (activeTab) => draft.current?.set({ activeTab }),
          (tab) => tab === "conditions" || !!mode,
        );
        if (went) requestAnimationFrame(() => focus()?.focus());
      }}
    >
      <Editor bodyRef={body} draftRef={draft} />
    </AsDialog>
  );
}

interface EditorProps {
  bodyRef: RefObject<HTMLDivElement | null>;
  /** The draft, for the keys of the dialog around. */
  draftRef: RefObject<Draft | null>;
}

function Editor({ bodyRef, draftRef }: EditorProps) {
  const { t, locale } = useAsLocale();
  const draft = useAsFilterDialog();
  const { column, filter, keys, activeTab, chips, visibleChips, hiddenChipCount } = draft;
  const { mode, column: pickerColumn } = useAsValuePicker(column);
  const { filterValueHelp: Values } = useAsControls({ filterValueHelp: FilterValueHelp });
  useLayoutEffect(() => {
    draftRef.current = draft;
  });
  const { picked, filledCount } = filter;
  const conditions = column && <FilterConditions column={column} filter={filter} keys={keys} />;
  const [before, count, after] = textAround(
    t,
    chips.length === 1 ? "UI_FILTER_APPLIED_ONE" : "UI_FILTER_APPLIED",
    "count",
    { count: chips.length },
  );
  return (
    <>
      <div className="as-filter-dialog-header">
        <Dialog.Title className="as-filter-dialog-title">
          <span className="as-filter-dialog-title-label">{t("UI_FILTER_TITLE")}</span>
          <span className="as-filter-dialog-title-value">{column?.label}</span>
        </Dialog.Title>
        <Dialog.Description className="as-sr-only">{t("UI_FILTER_DESCRIPTION")}</Dialog.Description>
        <CloseButton className="as-filter-dialog-close" />
      </div>
      {pickerColumn && draft.hasPicker ? (
        <Tabs.Root
          ref={bodyRef}
          value={activeTab}
          onValueChange={(next) => draft.set({ activeTab: next as (typeof TABS)[number] })}
          className="as-filter-dialog-tabs"
        >
          <Tabs.List className="as-config-tabs-list">
            <Tab value="value-help" active={activeTab} count={picked.length}>
              {t("UI_FILTER_VALUES")}
            </Tab>
            <Tab value="conditions" active={activeTab} count={filledCount}>
              {t("UI_FILTER_CONDITIONS")}
            </Tab>
          </Tabs.List>
          <Tabs.Content value="value-help" className="as-filter-dialog-tab-content">
            <Values
              key={`${locale ?? ""}|${mode}`}
              column={pickerColumn}
              value={picked}
              onChange={(next) => filter.set({ picked: next })}
            />
          </Tabs.Content>
          <Tabs.Content
            value="conditions"
            className="as-filter-dialog-tab-content as-filter-dialog-tab-conditions"
          >
            {conditions}
          </Tabs.Content>
        </Tabs.Root>
      ) : (
        column && (
          <div ref={bodyRef} className="as-filter-dialog-body">
            {conditions}
          </div>
        )
      )}
      {chips.length > 0 && (
        <div className="as-filter-dialog-chips-bar">
          <div className="as-filter-dialog-chips-header">
            <span>
              {before}
              {count && <span className="as-filter-dialog-chips-count">{count}</span>}
              {after}
            </span>
            <button type="button" className="as-filter-dialog-clear-all" onClick={filter.clear}>
              {t("UI_CLEAR_ALL")}
            </button>
          </div>
          <div className="as-filter-dialog-chips">
            {visibleChips.map((chip) => (
              <span key={chip.key} className="as-filter-dialog-chip">
                {chip.label}
                <button
                  type="button"
                  className="as-filter-dialog-chip-remove"
                  aria-label={t("UI_REMOVE")}
                  onClick={chip.remove}
                >
                  <span className="i-as-close" aria-hidden="true" />
                </button>
              </span>
            ))}
            {hiddenChipCount > 0 && (
              <span className="as-filter-dialog-chips-more">
                {t("UI_MORE", { count: hiddenChipCount })}
              </span>
            )}
          </div>
        </div>
      )}
      <div className="as-filter-dialog-footer">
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

interface TabProps {
  value: (typeof TABS)[number];
  active: string;
  count: number;
  children: ReactNode;
}

function Tab({ value, active, count, children }: TabProps) {
  return (
    <Tabs.Trigger value={value} className="as-config-tab-trigger">
      {children}
      {count > 0 && (
        <span
          className={cx("as-config-tab-count", value === active && "as-config-tab-count-active")}
        >
          {count}
        </span>
      )}
    </Tabs.Trigger>
  );
}
