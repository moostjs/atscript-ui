import { useEffect, useRef, useState, type RefObject } from "react";
import { flushSync } from "react-dom";
import { useAsLocale } from "@atscript/react-form/locale";
import type { LevelRow, TotalRow } from "@atscript/ui-core/table";
import { cx } from "../../class-names";
import type { AsGroupingLists, AsLevelList } from "../../hooks";
import { AddList } from "./add-list";
import { ChoiceItems, GroupingMenu, GroupingMenuItem } from "./grouping-menu";
import { Stepper } from "./stepper";

const TEXTS = {
  levels: { name: "UI_GROUP_BY", none: "UI_GROUP_NO_LEVELS", add: "UI_GROUP_ADD_LEVEL" },
  totals: { name: "UI_GROUP_TOTALS", none: "UI_GROUP_NO_TOTALS", add: "UI_GROUP_ADD_TOTAL" },
};

const nameOf = (row: LevelRow | TotalRow) => ("fns" in row ? row.text : row.label);

/** As long as the color of a new row fades. */
const NEW_MS = 1100;

function useAdded() {
  const [added, setAdded] = useState<string | null>(null);
  useEffect(() => {
    if (added === null) return undefined;
    const fading = setTimeout(() => setAdded(null), NEW_MS);
    return () => clearTimeout(fading);
  }, [added]);
  return [added, setAdded] as const;
}

const rowIn = (box: RefObject<HTMLElement | null>, id: string | null) =>
  [...box.current!.querySelectorAll<HTMLElement>("[data-as-row]")].find(
    (row) => row.dataset.asRow === id,
  );
/** "Remove" of a row; without one the first field that can be added. */
function focusRow(box: RefObject<HTMLElement | null>, id: string | null) {
  const button =
    rowIn(box, id)?.querySelector<HTMLElement>(":scope > .as-chosen-list-btn") ??
    box.current!.querySelector<HTMLElement>(".as-add-list-btn");
  button?.focus();
}

export interface ChosenListProps {
  lists: AsGroupingLists;
  of: "levels" | "totals";
}

/**
 * The levels or the totals of a table: what is chosen, in its order, and below it what can be added.
 * The settings show both over their copy, the panels of the bar over the grouping itself.
 */
export function ChosenList({ lists, of }: ChosenListProps) {
  const { t } = useAsLocale();
  const { levels, totals } = lists;
  const list = of === "levels" ? levels : totals;
  const texts = TEXTS[of];
  const box = useRef<HTMLDivElement>(null);
  const [added, setAdded] = useAdded();

  function add(field: string, button: HTMLElement) {
    const hadFocus = document.activeElement === button;
    let id: string | null = null;
    flushSync(() => {
      id = list.add(field);
      setAdded(id);
    });
    if (id === null) return;
    if (hadFocus && button.isConnected) button.focus({ preventScroll: true });
    else if (hadFocus) focusRow(box, id);
    rowIn(box, id)?.scrollIntoView({ block: "nearest" });
  }
  function remove(id: string) {
    let next: string | null = null;
    flushSync(() => {
      next = list.remove(id);
    });
    focusRow(box, next);
  }
  function showUsual() {
    flushSync(totals.addUsual);
    box.current!.querySelector<HTMLElement>(".as-chosen-list-item > .as-chosen-list-btn")?.focus();
  }

  return (
    <div ref={box} className="as-chosen-list-box">
      {list.rows.length > 0 ? (
        // Safari takes the role from a list without bullets.
        // eslint-disable-next-line jsx-a11y/no-redundant-roles
        <ol className="as-chosen-list" role="list" aria-label={t(texts.name)}>
          {(of === "levels" ? levels.rows : totals.rows).map((row) => (
            <li
              key={row.id}
              className={cx(
                "as-chosen-list-item",
                row.dragging && "as-orderable-list-item-dragging",
                row.id === added && "as-chosen-list-item-new",
              )}
              data-as-row={row.id}
              data-as-name-box=""
            >
              <Grip
                name={nameOf(row)}
                row={row}
                gripProps={"fns" in row ? totals.getGripProps(row) : levels.getGripProps(row)}
                onMove={(step) => list.move(row.id, step)}
              />
              {/* The list itself says "1 of 3". */}
              {of === "levels" && (
                <span className="as-sorter-index" aria-hidden="true">
                  {row.index}
                </span>
              )}
              <span className="as-chosen-list-name" data-as-name="">
                {row.label}
              </span>
              {"fns" in row ? (
                <Stepper row={row} totals={totals} />
              ) : (
                row.period && <Period row={row} setPeriod={levels.setPeriod} />
              )}
              <button
                type="button"
                className="as-chosen-list-btn"
                aria-label={`${t("UI_REMOVE")} ${nameOf(row)}`}
                onClick={() => remove(row.id)}
              >
                <span className="i-as-close" aria-hidden="true" />
              </button>
              {row.drop === "before" && (
                <div className="as-orderable-list-drop-indicator" aria-hidden="true" />
              )}
              {row.drop === "after" && (
                <div className="as-orderable-list-drop-indicator-end" aria-hidden="true" />
              )}
            </li>
          ))}
        </ol>
      ) : (
        <div className="as-chosen-list-empty">
          <p className="as-chosen-list-empty-text">{t(texts.none)}</p>
          {of === "totals" && totals.canAdd && (
            <button type="button" className="as-grouping-btn" onClick={showUsual}>
              <span className="as-grouping-btn-label">{t("UI_GROUP_USUAL_TOTALS")}</span>
            </button>
          )}
        </div>
      )}
      {list.canAdd && <AddList list={list} label={t(texts.add)} titled onAdd={add} />}
    </div>
  );
}

interface GripProps {
  name: string;
  row: Pick<LevelRow, "canMoveUp" | "canMoveDown">;
  gripProps: ReturnType<AsLevelList["getGripProps"]>;
  onMove: (step: -1 | 1) => void;
}

/** Drags its row, and moves it by the arrow keys; a press opens a menu for those who can do neither. */
function Grip({ name, row, gripProps, onMove }: GripProps) {
  const { t } = useAsLocale();
  const label = t("UI_GROUP_REORDER", { name });
  return (
    <GroupingMenu
      label={label}
      button={
        <button type="button" className="as-chosen-list-grip" aria-label={label} {...gripProps}>
          <span className="i-as-grip" aria-hidden="true" />
        </button>
      }
    >
      <GroupingMenuItem
        label={t("UI_TABLE_MOVE_UP")}
        icon="i-as-chevron-up"
        disabled={!row.canMoveUp}
        when="stay"
        onSelect={() => onMove(-1)}
      />
      <GroupingMenuItem
        label={t("UI_TABLE_MOVE_DOWN")}
        icon="i-as-chevron-down"
        disabled={!row.canMoveDown}
        when="stay"
        onSelect={() => onMove(1)}
      />
    </GroupingMenu>
  );
}

function Period({ row, setPeriod }: { row: LevelRow } & Pick<AsLevelList, "setPeriod">) {
  const { t } = useAsLocale();
  return (
    <GroupingMenu
      label={t("UI_GROUP_PERIOD")}
      button={
        <button
          type="button"
          className="as-grouping-btn"
          aria-label={`${row.label}, ${t("UI_GROUP_PERIOD")}: ${row.periodText}`}
        >
          <span className="as-grouping-btn-label">{row.periodText}</span>
          <span className="as-grouping-chip-chevron i-as-chevron-down" aria-hidden="true" />
        </button>
      }
    >
      <ChoiceItems
        choices={row.periods}
        chosen={row.period}
        onSelect={(period) => setPeriod(row.id, period)}
      />
    </GroupingMenu>
  );
}
