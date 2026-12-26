import { Fragment, memo, useId, useRef, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { useAsLocale } from "@atscript/react-form/locale";
import type { LevelRow } from "@atscript/ui-core/table";
import { cx } from "../../class-names";
import {
  useAsGroupingBar,
  useAsTableMaps,
  useTableContext,
  type AsGroupingLists,
  type AsLevelList,
} from "../../hooks";
import { AddList } from "./add-list";
import { ChosenList } from "./chosen-list";
import {
  ChoiceItems,
  GroupingMenu,
  GroupingMenuItem,
  GroupingMenuSeparator,
} from "./grouping-menu";
import { GroupingPanel } from "./grouping-panel";

export interface GroupingBarProps {
  /** How many levels the groups on the page have. */
  depth: number;
  onOpenAll: () => unknown;
  onCloseAll: () => void;
  /** "Open all" has stopped at its limit. */
  note: string;
}

/**
 * What the table is grouped by, and its totals, to change. On a phone it is a line of three buttons;
 * the page has both, and its CSS shows one.
 */
export const GroupingBar = memo(function GroupingBar(props: GroupingBarProps) {
  const { depth, onOpenAll, onCloseAll, note } = props;
  const { t } = useAsLocale();
  const lists = useAsGroupingBar();
  const { levels, pathText } = lists;
  const { configDialog } = useAsTableMaps().controls ?? {};
  const settings = configDialog !== null && <Settings />;
  return (
    <>
      <div
        className="as-grouping-bar as-grouping-bar-wide"
        role="group"
        aria-label={t("UI_GROUP_SETTINGS")}
      >
        <Chips levels={levels} />
        <Totals lists={lists} />
        <div className="as-grouping-bar-end">
          {depth > 1 && (
            <>
              <Tool icon="i-as-expand-all" text={t("UI_GROUP_OPEN_ALL")} onPress={onOpenAll} />
              <Tool icon="i-as-collapse-all" text={t("UI_GROUP_CLOSE_ALL")} onPress={onCloseAll} />
            </>
          )}
          {settings}
        </div>
      </div>
      <div className="as-grouping-bar-phone" role="group" aria-label={t("UI_GROUP_SETTINGS")}>
        {(levels.rows.length > 0 || levels.canAdd) && (
          <GroupingPanel
            label={t("UI_GROUP_BY")}
            list={levels}
            button={
              <button
                type="button"
                className="as-grouping-btn as-grouping-btn-path"
                aria-label={pathText ? `${t("UI_GROUP_BY")}: ${pathText}` : undefined}
              >
                <span className="as-grouping-btn-icon i-as-grouping" aria-hidden="true" />
                <span className="as-grouping-btn-label">
                  {pathText || t("UI_GROUP_ADD_GROUPS")}
                </span>
                <Chevron />
              </button>
            }
          >
            <ChosenList lists={lists} of="levels" />
          </GroupingPanel>
        )}
        <Totals lists={lists} />
        {settings}
      </div>
      {/* A screen reader hears it from the status of the table. */}
      {note && (
        <p className="as-grouping-bar-note" aria-hidden="true">
          {note}
        </p>
      )}
    </>
  );
});

const Chevron = () => (
  <span className="as-grouping-chip-chevron i-as-chevron-down" aria-hidden="true" />
);

interface ToolProps {
  icon: string;
  text: string;
  onPress: (button: HTMLElement) => unknown;
}

const Tool = ({ icon, text, onPress }: ToolProps) => (
  <button
    type="button"
    className="as-grouping-btn"
    aria-label={text}
    title={text}
    onClick={(event) => void onPress(event.currentTarget)}
  >
    <span className={cx("as-grouping-btn-icon", icon)} aria-hidden="true" />
  </button>
);

function Settings() {
  const { t } = useAsLocale();
  const table = useTableContext();
  return (
    <Tool
      icon="i-as-settings"
      text={t("UI_TABLE_SETTINGS")}
      onPress={(button) => {
        // Safari does not focus a button that is clicked, and the dialog gives the focus back.
        button.focus({ preventScroll: true });
        table.showConfigDialog("groups");
      }}
    />
  );
}

/** The levels as chips, and "Add group" behind them. */
function Chips({ levels }: { levels: AsLevelList }) {
  const { t } = useAsLocale();
  const id = useId();
  const list = useRef<HTMLUListElement>(null);
  const { rows } = levels;
  /** The button of a chip, without one that of "Add group". */
  function focusChip(chip: string | null) {
    const items = [...list.current!.querySelectorAll<HTMLElement>("li")];
    const item = items.find((one) => one.dataset.asRow === chip) ?? items.at(-1);
    item?.querySelector("button")?.focus();
  }
  function add(field: string, close: () => void) {
    let chip: string | null = null;
    flushSync(() => {
      chip = levels.add(field);
      close();
    });
    // With nothing left to add, the button is gone that would have the focus again.
    if (list.current!.lastElementChild?.hasAttribute("data-as-row")) focusChip(chip);
  }
  function remove(chip: string) {
    let next: string | null = null;
    flushSync(() => {
      next = levels.remove(chip);
    });
    focusChip(next);
  }
  const text = rows.length > 0 ? t("UI_GROUP_ADD") : undefined;
  return (
    <div className="as-grouping-bar-part">
      <span className="as-grouping-bar-label" id={id}>
        {t("UI_GROUP_BY")}
      </span>
      {/* Safari takes the role from a list without bullets. */}
      {/* eslint-disable-next-line jsx-a11y/no-redundant-roles */}
      <ul ref={list} className="as-grouping-chips" role="list" aria-labelledby={id}>
        {rows.map((row, i) => (
          <Fragment key={row.id}>
            {i > 0 && (
              <li className="as-grouping-chip-into i-as-chevron-right" aria-hidden="true" />
            )}
            <li
              {...levels.getDragProps(row)}
              className={cx(
                "as-grouping-chip as-th-reorderable",
                row.dragging && "as-th-dragging",
                row.drop === "before" && "as-th-drop-indicator-before",
                row.drop === "after" && "as-th-drop-indicator-after",
              )}
              data-as-name-box=""
            >
              <Chip row={row} levels={levels} onRemove={() => remove(row.id)} />
              <button
                type="button"
                className="as-grouping-chip-remove"
                aria-label={`${t("UI_REMOVE")} ${row.label}`}
                onClick={() => remove(row.id)}
              >
                <span className="i-as-close" aria-hidden="true" />
              </button>
            </li>
          </Fragment>
        ))}
        {levels.canAdd && (
          <li>
            <GroupingPanel
              label={t("UI_GROUP_ADD")}
              list={levels}
              isAdd
              button={
                <button type="button" className="as-grouping-btn" aria-label={text} title={text}>
                  <span className="as-grouping-btn-icon i-as-plus" aria-hidden="true" />
                  {!text && (
                    <span className="as-grouping-btn-label">{t("UI_GROUP_ADD_GROUPS")}</span>
                  )}
                </button>
              }
            >
              {(close) => (
                <AddList
                  list={levels}
                  label={t("UI_GROUP_ADD")}
                  onAdd={(field) => add(field, close)}
                />
              )}
            </GroupingPanel>
          </li>
        )}
      </ul>
    </div>
  );
}

interface ChipProps {
  row: LevelRow;
  levels: AsLevelList;
  onRemove: () => void;
}

/** The button of a chip, and its menu: the period, the order, "Remove". */
function Chip({ row, levels, onRemove }: ChipProps) {
  const { t } = useAsLocale();
  const { id, label, period, canMoveUp, canMoveDown } = row;
  return (
    <GroupingMenu
      label={label}
      button={
        <button type="button" className="as-grouping-chip-btn">
          <span className="as-grouping-chip-text" data-as-name="">
            {label}
          </span>
          {period && <span className="as-grouping-chip-period">{row.periodText}</span>}
          <Chevron />
        </button>
      }
    >
      {period && (
        <>
          <div className="as-column-menu-label">{t("UI_GROUP_PERIOD")}</div>
          <ChoiceItems
            choices={row.periods}
            chosen={period}
            onSelect={(next) => levels.setPeriod(id, next)}
          />
          <GroupingMenuSeparator />
        </>
      )}
      {canMoveUp && (
        <GroupingMenuItem
          label={t("UI_GROUP_LEVEL_UP")}
          icon="i-as-chevron-up"
          onSelect={() => levels.move(id, -1)}
        />
      )}
      {canMoveDown && (
        <GroupingMenuItem
          label={t("UI_GROUP_LEVEL_DOWN")}
          icon="i-as-chevron-down"
          onSelect={() => levels.move(id, 1)}
        />
      )}
      {(canMoveUp || canMoveDown) && <GroupingMenuSeparator />}
      <GroupingMenuItem label={t("UI_REMOVE")} icon="i-as-close" when="later" onSelect={onRemove} />
    </GroupingMenu>
  );
}

/** The button "Totals", and its panel. */
function Totals({ lists }: { lists: AsGroupingLists }) {
  const { t } = useAsLocale();
  const { rows, canAdd } = lists.totals;
  if (rows.length === 0 && !canAdd) return null;
  const content: ReactNode =
    rows.length > 0 ? (
      <>
        <span className="as-grouping-btn-label">{t("UI_GROUP_TOTALS")}</span>
        <span className="as-config-tab-count">{rows.length}</span>
        <Chevron />
      </>
    ) : (
      <>
        <span className="as-grouping-btn-icon i-as-plus" aria-hidden="true" />
        <span className="as-grouping-btn-label">{t("UI_GROUP_ADD_TOTALS")}</span>
      </>
    );
  return (
    <GroupingPanel
      label={t("UI_GROUP_TOTALS")}
      list={lists.totals}
      button={
        <button type="button" className="as-grouping-btn">
          {content}
        </button>
      }
    >
      <ChosenList lists={lists} of="totals" />
    </GroupingPanel>
  );
}
