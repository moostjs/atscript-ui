import { memo, useId, useLayoutEffect, useRef, useState } from "react";
import { DropdownMenu } from "radix-ui";
import type { PeriodUnit } from "@atscript/ui";
import { useAsLocale } from "@atscript/react-form/locale";
import type { AddableField, LevelRow } from "@atscript/ui-core/table";
import { cx } from "../../class-names";
import {
  useAsGroupingBar,
  useTableContext,
  type AsGroupingLists,
  type AsLevelList,
} from "../../hooks";
import { TotalLabel } from "./analytical-parts";
import { AsMenu } from "./as-menu";

export interface GroupingBarProps {
  onOpenAll: () => unknown;
  onCloseAll: () => void;
  /** "Open all" has stopped at its limit. */
  note: string;
}

/** What the table is grouped by, and its totals, to change. */
export const GroupingBar = memo(function GroupingBar(props: GroupingBarProps) {
  const { onOpenAll, onCloseAll, note } = props;
  const { t } = useAsLocale();
  const id = useId();
  const { levels, totals } = useAsGroupingBar();
  const { rows: chips, addable } = levels;
  const list = useRef<HTMLUListElement>(null);
  /** The place in the list that takes the focus: the button that had it goes away. */
  const next = useRef<number>(undefined);
  useLayoutEffect(() => {
    if (next.current === undefined) return;
    list.current?.children[next.current]?.querySelector("button")?.focus();
    next.current = undefined;
  }, [chips]);
  function add(field: string) {
    levels.add(field);
    if (addable.length === 1) next.current = chips.length;
  }
  function remove(id: string) {
    const kept = chips.filter((chip) => chip.id !== id);
    const taker = levels.remove(id);
    // "Add group" stands behind the chips.
    next.current = taker === null ? kept.length : kept.findIndex((chip) => chip.id === taker);
  }
  return (
    <div className="as-grouping-bar" role="group" aria-label={t("UI_TABLE_GROUPS")}>
      <div className="as-grouping-bar-part">
        <span className="as-grouping-bar-label" id={id}>
          {t("UI_GROUP_BY")}
        </span>
        {/* Safari takes the role from a list without bullets. */}
        {/* eslint-disable-next-line jsx-a11y/no-redundant-roles */}
        <ul ref={list} className="as-grouping-chips" role="list" aria-labelledby={id}>
          {chips.map((chip) => (
            <li
              key={chip.id}
              {...levels.getDragProps(chip)}
              className={cx(
                "as-grouping-chip as-th-reorderable",
                chip.dragging && "as-th-dragging",
                chip.drop === "before" && "as-th-drop-indicator-before",
                chip.drop === "after" && "as-th-drop-indicator-after",
              )}
            >
              <Chip
                chip={chip}
                count={chips.length}
                setPeriod={levels.setPeriod}
                move={levels.move}
              />
              <button
                type="button"
                className="as-grouping-chip-remove"
                aria-label={`${t("UI_REMOVE")} ${chip.label}`}
                onClick={() => remove(chip.id)}
              >
                <span className="i-as-close" aria-hidden="true" />
              </button>
            </li>
          ))}
          {addable.length > 0 && (
            <li>
              <AddGroup addable={addable} onAdd={add} />
            </li>
          )}
        </ul>
      </div>
      <Totals list={totals} />
      {chips.length > 1 && (
        <div className="as-grouping-bar-end">
          <All icon="i-as-expand-all" text={t("UI_GROUP_OPEN_ALL")} onPress={onOpenAll} />
          <All icon="i-as-collapse-all" text={t("UI_GROUP_CLOSE_ALL")} onPress={onCloseAll} />
        </div>
      )}
      {/* A screen reader hears it from the status of the table. */}
      {note && (
        <p className="as-grouping-bar-note" aria-hidden="true">
          {note}
        </p>
      )}
    </div>
  );
});

const All = ({ icon, text, onPress }: { icon: string; text: string; onPress: () => unknown }) => (
  <button
    type="button"
    className="as-grouping-btn"
    aria-label={text}
    title={text}
    onClick={() => void onPress()}
  >
    <span className={cx("as-grouping-btn-icon", icon)} aria-hidden="true" />
    <span className="as-grouping-btn-label as-grouping-btn-label-wide">{text}</span>
  </button>
);

interface ChipProps extends Pick<AsLevelList, "setPeriod" | "move"> {
  chip: LevelRow;
  count: number;
}

function Chip({ chip, count, setPeriod, move }: ChipProps) {
  const { t } = useAsLocale();
  const [isOpen, setOpen] = useState(false);
  const { id, label, period, periodText, periods, canMoveUp, canMoveDown } = chip;
  const text = (
    <>
      <span className="as-grouping-chip-text">{label}</span>
      {periodText && <span className="as-grouping-chip-period">{periodText}</span>}
    </>
  );
  if (!period && count < 2) return <span className="as-grouping-chip-btn">{text}</span>;
  return (
    <AsMenu
      open={isOpen}
      onOpenChange={setOpen}
      className="as-grouping-menu"
      align="start"
      trigger={
        <button type="button" className="as-grouping-chip-btn">
          {text}
          <Chevron />
        </button>
      }
    >
      {periods.length > 0 && (
        <>
          <div className="as-column-menu-label">{t("UI_GROUP_PERIOD")}</div>
          <DropdownMenu.RadioGroup
            aria-label={t("UI_GROUP_PERIOD")}
            value={period}
            onValueChange={(value) => setPeriod(id, value as PeriodUnit)}
          >
            {periods.map((one) => (
              <DropdownMenu.RadioItem
                key={one.value}
                value={one.value}
                className="as-column-menu-item"
              >
                <Check />
                <span className="as-column-menu-item-label">{one.label}</span>
              </DropdownMenu.RadioItem>
            ))}
          </DropdownMenu.RadioGroup>
          {(canMoveUp || canMoveDown) && <Separator />}
        </>
      )}
      {canMoveUp && (
        <Item icon="i-as-chevron-up" label={t("UI_GROUP_LEVEL_UP")} onSelect={() => move(id, -1)} />
      )}
      {canMoveDown && (
        <Item
          icon="i-as-chevron-down"
          label={t("UI_GROUP_LEVEL_DOWN")}
          onSelect={() => move(id, 1)}
        />
      )}
    </AsMenu>
  );
}

function AddGroup({ addable, onAdd }: { addable: AddableField[]; onAdd: (field: string) => void }) {
  const { t } = useAsLocale();
  const [isOpen, setOpen] = useState(false);
  return (
    <AsMenu
      open={isOpen}
      onOpenChange={setOpen}
      className="as-grouping-menu"
      align="start"
      trigger={
        <button
          type="button"
          className="as-grouping-btn"
          aria-label={t("UI_GROUP_ADD")}
          title={t("UI_GROUP_ADD")}
        >
          <span className="as-grouping-btn-icon i-as-plus" aria-hidden="true" />
        </button>
      }
    >
      {addable.map(({ field, label }) => (
        <Item key={field} label={label} onSelect={() => onAdd(field)} />
      ))}
    </AsMenu>
  );
}

function Totals({ list }: { list: AsGroupingLists["totals"] }) {
  const { t } = useAsLocale();
  const table = useTableContext();
  const [isOpen, setOpen] = useState(false);
  return (
    <AsMenu
      open={isOpen}
      onOpenChange={setOpen}
      className="as-grouping-menu"
      align="start"
      trigger={
        <button type="button" className="as-grouping-btn">
          <span className="as-grouping-btn-label">{t("UI_GROUP_TOTALS")}</span>
          <span className="as-config-tab-count">{list.rows.length}</span>
          <Chevron />
        </button>
      }
    >
      {list.rows.map(({ id, label, fn }) => (
        <DropdownMenu.CheckboxItem
          key={id}
          className="as-column-menu-item"
          checked
          // The menu stays open for the next one.
          onSelect={(event) => {
            event.preventDefault();
            list.remove(id);
          }}
        >
          <Check />
          <span className="as-column-menu-item-label">
            <TotalLabel label={label} fn={fn} />
          </span>
        </DropdownMenu.CheckboxItem>
      ))}
      {list.addable.map(({ field, label, again }) => (
        <DropdownMenu.Item
          key={field}
          className="as-column-menu-item"
          onSelect={(event) => {
            event.preventDefault();
            list.add(field);
          }}
        >
          <span className="as-column-menu-item-icon i-as-plus" aria-hidden="true" />
          <span className="as-column-menu-item-label">
            {again ? `${label} ${t("UI_GROUP_AGAIN")}` : label}
          </span>
        </DropdownMenu.Item>
      ))}
      <Separator />
      <Item
        icon="i-as-settings"
        label={t("UI_TABLE_SETTINGS")}
        onSelect={() => table.showConfigDialog("groups")}
      />
    </AsMenu>
  );
}

const Chevron = () => (
  <span className="as-grouping-chip-chevron i-as-chevron-down" aria-hidden="true" />
);
const Check = () => <span className="as-column-menu-item-check i-as-check" aria-hidden="true" />;
const Separator = () => <DropdownMenu.Separator className="as-column-menu-separator" />;

interface ItemProps {
  icon?: string;
  label: string;
  onSelect: () => void;
}

const Item = ({ icon, label, onSelect }: ItemProps) => (
  <DropdownMenu.Item className="as-column-menu-item" onSelect={onSelect}>
    {icon && <span className={cx("as-column-menu-item-icon", icon)} aria-hidden="true" />}
    <span className="as-column-menu-item-label">{label}</span>
  </DropdownMenu.Item>
);
