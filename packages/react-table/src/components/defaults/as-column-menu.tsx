import { DropdownMenu } from "radix-ui";
import { useAsLocale } from "@atscript/react-form/locale";
import { cx } from "../../class-names";
import { useAsColumnMenu } from "../../hooks";
import { AsMenu } from "../internal/as-menu";
import type { AsColumnMenuProps } from "../types";

/** The menu of a column: sort, filter, width, hide. */
export function AsColumnMenu({ children, ...props }: AsColumnMenuProps) {
  const { t } = useAsLocale();
  const menu = useAsColumnMenu(props);
  const { showSort, showFilters, showFitWidth, showResetWidth, showHide, filledCount, isOpen } =
    menu;
  if (!menu.hasAnyItem) return children({ isOpen: false, hasMenu: false });
  const { sort } = props;
  return (
    <AsMenu
      open={isOpen}
      onOpenChange={menu.setOpen}
      trigger={children({ isOpen, hasMenu: true })}
      className="as-column-menu-content"
      align="start"
    >
      {showSort && (
        <>
          <div className="as-column-menu-label">{t("UI_TABLE_SORT")}</div>
          <Item
            icon="i-as-arrow-up"
            label={t("UI_TABLE_ASCENDING")}
            hint="A"
            active={sort === "asc"}
            onSelect={() => menu.sort("asc")}
          />
          <Item
            icon="i-as-arrow-down"
            label={t("UI_TABLE_DESCENDING")}
            hint="D"
            active={sort === "desc"}
            onSelect={() => menu.sort("desc")}
          />
        </>
      )}
      {showSort && (showFilters || showHide) && <Separator />}
      {showFilters && (
        <Item
          icon="i-as-filter"
          label={t("UI_TABLE_FILTER_MENU")}
          hint="F"
          active={filledCount > 0}
          count={filledCount}
          onSelect={props.onFilter}
        />
      )}
      {showFilters && filledCount > 0 && (
        <Item
          icon="i-as-close"
          label={t("UI_TABLE_CLEAR_FILTERS")}
          hint="C"
          onSelect={props.onFiltersOff}
        />
      )}
      {showFilters && (showFitWidth || showResetWidth || showHide) && <Separator />}
      {showFitWidth && (
        <Item
          icon="i-as-columns"
          label={t("UI_TABLE_FIT_WIDTH")}
          hint="T"
          onSelect={() => props.onFitWidth?.()}
        />
      )}
      {showResetWidth && (
        <Item
          icon="i-as-refresh"
          label={t("UI_TABLE_RESET_WIDTH")}
          hint="W"
          onSelect={props.onResetWidth}
        />
      )}
      {(showFitWidth || showResetWidth) && showHide && <Separator />}
      {showHide && (
        <Item
          icon="i-as-eye-slash"
          label={t("UI_TABLE_HIDE_COLUMN")}
          hint="H"
          className="as-column-menu-item-danger"
          onSelect={props.onHide}
        />
      )}
    </AsMenu>
  );
}

const Separator = () => <DropdownMenu.Separator className="as-column-menu-separator" />;

interface ItemProps {
  icon: string;
  label: string;
  hint: string;
  active?: boolean;
  count?: number;
  className?: string | undefined;
  onSelect: () => void;
}

function Item({ icon, label, hint, active, count, className, onSelect }: ItemProps) {
  return (
    <DropdownMenu.Item
      className={cx("as-column-menu-item", active && "as-column-menu-item-active", className)}
      onSelect={onSelect}
    >
      <span className={cx("as-column-menu-item-icon", icon)} aria-hidden="true" />
      <span className="as-column-menu-item-label">{label}</span>
      {!!count && <span className="as-column-menu-item-badge">{count}</span>}
      <span className="as-column-menu-item-hint">{hint}</span>
    </DropdownMenu.Item>
  );
}
