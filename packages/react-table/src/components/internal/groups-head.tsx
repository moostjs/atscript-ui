import { memo, useId, useRef, useState, type ReactNode, type Ref } from "react";
import { flushSync } from "react-dom";
import { useAsLocale } from "@atscript/react-form/locale";
import { stepTowards, type TotalHeader } from "@atscript/ui-core/table";
import { cx } from "../../class-names";
import type { AsTotalList, UseTableGroupsReturn } from "../../hooks";
import { TotalLabel } from "./analytical-parts";
import { HEADER, type GroupFocus } from "./group-focus";
import {
  ChoiceItems,
  GroupingMenu,
  GroupingMenuItem,
  GroupingMenuSeparator,
} from "./grouping-menu";

type Direction = TotalHeader["direction"];
const ariaSortOf = (direction: Direction) => direction && (`${direction}ending` as const);

type Groups = Pick<
  UseTableGroupsReturn,
  "groupDirection" | "sortBy" | "depth" | "openAll" | "closeAll"
>;

export interface GroupsHeadProps extends Groups, Pick<UseTableGroupsReturn, "totals"> {
  /** The same totals, to change. */
  list: AsTotalList;
  /** The user has chosen no level. */
  isUngrouped: boolean;
  focus: GroupFocus;
}

export const GroupsHead = memo(function GroupsHead(props: GroupsHeadProps) {
  const { totals, list, isUngrouped, groupDirection, focus } = props;
  const { t } = useAsLocale();
  const [buttons] = useState(() => new Map<string, HTMLElement>());
  const line = useRef<HTMLTableRowElement>(null);
  /** The button of a total, without one the first of the table. */
  const focusHeader = (id: string | null | undefined) => {
    const button =
      buttons.get(id ?? "") ?? line.current!.closest("table")!.querySelector<HTMLElement>("button");
    button?.focus();
    return button;
  };
  function remove(id: string) {
    let next: string | null = null;
    flushSync(() => {
      next = list.remove(id);
    });
    focusHeader(next);
  }
  function addAnother(id: string) {
    let added: string | null = null;
    flushSync(() => {
      added = list.addAnother(id);
    });
    focusHeader(added)?.click();
  }
  function showUsual() {
    flushSync(list.addUsual);
    line.current!.querySelector<HTMLElement>(".as-th-btn-number")?.focus();
  }
  return (
    <thead className="as-analytical-table-head">
      <tr ref={line}>
        <th
          scope="col"
          className="as-analytical-table-group"
          aria-sort={isUngrouped ? undefined : ariaSortOf(groupDirection)}
        >
          {isUngrouped ? (
            <span className="as-th-label">{t("UI_GROUP_COLUMN")}</span>
          ) : (
            <GroupHeader {...props} buttonRef={(button) => focus.register(HEADER, button)} />
          )}
        </th>
        {totals.map((header) => (
          <th
            key={header.id}
            {...(totals.length > 1 && list.getDragProps(header))}
            scope="col"
            className={cx(
              "as-analytical-table-head-number",
              totals.length > 1 && "as-th-reorderable",
              header.dragging && "as-th-dragging",
              header.drop === "before" && "as-th-drop-indicator-before",
              header.drop === "after" && "as-th-drop-indicator-after",
            )}
            data-as-name-box=""
            aria-sort={isUngrouped ? undefined : ariaSortOf(header.direction)}
          >
            <TotalHead
              header={header}
              list={list}
              depth={props.depth}
              sortBy={props.sortBy}
              buttonRef={(button) => {
                if (button) buttons.set(header.id, button);
                else buttons.delete(header.id);
              }}
              onRemove={() => remove(header.id)}
              onAddAnother={() => addAnother(header.id)}
            />
          </th>
        ))}
        {totals.length === 0 && (
          <th className="as-analytical-table-head-number">
            {list.canAdd && (
              <button type="button" className="as-grouping-btn" onClick={showUsual}>
                <span className="as-grouping-btn-label">{t("UI_GROUP_USUAL_TOTALS")}</span>
              </button>
            )}
          </th>
        )}
      </tr>
    </thead>
  );
});

interface HeadMenuProps {
  label: string;
  /** How the groups are sorted by it. */
  direction: Direction;
  /** Of a column of numbers: to the right, and a long name is cut. */
  isTotal?: boolean;
  buttonRef: Ref<HTMLButtonElement>;
  onOpen?: () => void;
  /** What it says; without it `label`. */
  name?: ReactNode;
  children: ReactNode;
}

/** The button in a header, and its menu. */
function HeadMenu(props: HeadMenuProps) {
  const { label, direction, isTotal, buttonRef, onOpen, name = label, children } = props;
  return (
    <GroupingMenu
      label={label}
      {...(onOpen && { onOpen })}
      button={
        <button
          ref={buttonRef}
          type="button"
          className={cx("as-th-btn", isTotal && "as-th-btn-number")}
        >
          <span className={cx("as-th-label", isTotal && "as-th-label-total")}>{name}</span>
          <span className="as-th-indicators">
            {direction && (
              <span
                className={cx(
                  "as-th-sort",
                  direction === "asc" ? "i-as-arrow-up" : "i-as-arrow-down",
                )}
                aria-hidden="true"
              />
            )}
            <span className="as-th-chevron i-as-chevron-down" aria-hidden="true" />
          </span>
        </button>
      }
    >
      {children}
    </GroupingMenu>
  );
}

interface GroupHeaderProps extends Groups, Pick<HeadMenuProps, "buttonRef"> {}

/** The header of the groups: their order, and all open or closed. */
function GroupHeader(props: GroupHeaderProps) {
  const { groupDirection, sortBy, depth, openAll, closeAll, buttonRef } = props;
  const { t } = useAsLocale();
  return (
    <HeadMenu label={t("UI_GROUP_COLUMN")} direction={groupDirection} buttonRef={buttonRef}>
      <GroupingMenuItem
        label={t("UI_GROUP_FIRST_TO_LAST")}
        checked={groupDirection === "asc"}
        onSelect={() => sortBy("group", "asc")}
      />
      <GroupingMenuItem
        label={t("UI_GROUP_LAST_TO_FIRST")}
        checked={groupDirection === "desc"}
        onSelect={() => sortBy("group", "desc")}
      />
      {depth > 1 && (
        <>
          <GroupingMenuSeparator />
          <GroupingMenuItem
            label={t("UI_GROUP_OPEN_ALL")}
            icon="i-as-expand-all"
            onSelect={() => void openAll()}
          />
          <GroupingMenuItem
            label={t("UI_GROUP_CLOSE_ALL")}
            icon="i-as-collapse-all"
            onSelect={closeAll}
          />
        </>
      )}
    </HeadMenu>
  );
}

interface TotalHeadProps
  extends Pick<Groups, "depth" | "sortBy">, Pick<HeadMenuProps, "buttonRef"> {
  header: TotalHeader;
  list: AsTotalList;
  /** Both once the menu is closed: they place the focus. */
  onRemove: () => void;
  onAddAnother: () => void;
}

/** The header of a total: the order of the groups by it, its function, its place, "Remove". */
function TotalHead(props: TotalHeadProps) {
  const { header, list, depth, sortBy, buttonRef, onRemove, onAddAnother } = props;
  const { t } = useAsLocale();
  const reasonId = useId();
  const label = useRef<HTMLSpanElement>(null);
  /** The step of a total to the left; the other way round on a page from right to left. */
  const [left, setLeft] = useState<-1 | 1>(-1);
  const { id, total, fns, fnName, direction, reason, canMoveUp, canMoveDown } = header;
  const sorts = [
    ["desc", "UI_GROUP_LARGEST_FIRST"],
    ["asc", "UI_GROUP_SMALLEST_FIRST"],
  ] as const;
  const moves = [
    ["UI_GROUP_MOVE_LEFT", "i-as-chevron-left", left],
    ["UI_GROUP_MOVE_RIGHT", "i-as-chevron-right", left < 0 ? 1 : -1],
  ] as const;
  return (
    <HeadMenu
      label={header.text}
      direction={direction}
      isTotal
      buttonRef={buttonRef}
      name={<TotalLabel ref={label} label={header.label} fn={header.fn} />}
      onOpen={() => setLeft(stepTowards("left", label.current!))}
    >
      <div className="as-grouping-menu-title">
        {header.label}
        {fnName && (
          <>
            {" "}
            <span className="as-th-label-fn">{fnName}</span>
          </>
        )}
      </div>
      {/* Without groups there is nothing to sort. */}
      {depth > 0 && (
        <>
          {sorts.map(([way, text], i) => (
            <GroupingMenuItem
              key={way}
              label={t(text)}
              checked={direction === way}
              disabled={!!reason}
              {...(i === 0 ? { reason, reasonId } : { describedBy: reason && reasonId })}
              onSelect={() => sortBy(total, way)}
            />
          ))}
          <GroupingMenuSeparator />
        </>
      )}
      {fns.length > 1 && (
        <>
          <ChoiceItems choices={fns} chosen={total.fn} onSelect={(fn) => list.setFn(id, fn)} />
          {header.canAddAnother && (
            <GroupingMenuItem
              label={t("UI_GROUP_ANOTHER_COLUMN")}
              icon="i-as-plus"
              when="later"
              onSelect={onAddAnother}
            />
          )}
          <GroupingMenuSeparator />
        </>
      )}
      {(canMoveUp || canMoveDown) && (
        <>
          {moves.map(([text, icon, by]) => (
            <GroupingMenuItem
              key={text}
              label={t(text)}
              icon={icon}
              disabled={by < 0 ? !canMoveUp : !canMoveDown}
              when="stay"
              onSelect={() => list.move(id, by)}
            />
          ))}
          <GroupingMenuSeparator />
        </>
      )}
      <GroupingMenuItem label={t("UI_REMOVE")} icon="i-as-close" when="later" onSelect={onRemove} />
    </HeadMenu>
  );
}
