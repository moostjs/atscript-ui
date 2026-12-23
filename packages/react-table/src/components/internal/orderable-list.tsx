import type { ReactNode } from "react";
import { useAsPicker } from "@atscript/react-form";
import { useAsLocale } from "@atscript/react-form/locale";
import { cx } from "../../class-names";
import { asCoreEvent, useAsOrderableList, type UseAsOrderableListOptions } from "../../hooks";

export interface OrderableListProps<T> extends UseAsOrderableListOptions<T> {
  /** In place of the label. */
  renderLabel?: (item: { label: string; value: string }) => ReactNode;
  /** After the label. */
  renderExtra?: (value: string) => ReactNode;
}

/** The list has no popup to open or close. */
const stays = () => {};

/** A list to choose from and to put in order. */
export function OrderableList<T>({ renderLabel, renderExtra, ...options }: OrderableListProps<T>) {
  const { t } = useAsLocale();
  const list = useAsOrderableList(options);
  const { shown, selected, dragIndex, dropIndex } = list;
  const last = options.items.length;
  function toggle(value: string) {
    if (list.isDisabled(value)) return;
    const isOn = selected.includes(value);
    list.set({ selected: isOn ? selected.filter((v) => v !== value) : [...selected, value] });
    list.commit();
  }
  const { inputProps, listProps, getOptionProps, markFirst } = useAsPicker({
    items: shown,
    getKey: (item) => item.value,
    isSelected: (item) => selected.includes(item.value),
    onPick: (item) => toggle(item.value),
    open: true,
    onOpenChange: stays,
    multiple: true,
  });
  return (
    <div className="as-orderable-list-box">
      <div className="as-orderable-list-toolbar">
        <div className="as-orderable-list-search-wrap">
          <span className="as-orderable-list-search-icon i-as-search" aria-hidden="true" />
          <input
            {...inputProps}
            type="text"
            className="as-orderable-list-search"
            value={list.search}
            placeholder={t("UI_SEARCH_PLACEHOLDER")}
            onChange={(event) => {
              list.set({ search: event.target.value });
              markFirst();
            }}
          />
        </div>
        <div className="as-orderable-list-toolbar-actions">
          <button type="button" className="as-orderable-list-toolbar-btn" onClick={list.selectAll}>
            {t("UI_SELECT_ALL")}
          </button>
          <button
            type="button"
            className="as-orderable-list-toolbar-btn"
            onClick={list.deselectAll}
          >
            {t("UI_TABLE_NONE")}
          </button>
        </div>
      </div>
      <div {...listProps} className="as-orderable-list-items">
        {shown.map((item, at) => {
          const { value, label, index } = item;
          const disabled = list.isDisabled(value);
          const isOn = selected.includes(value);
          return (
            <div
              key={value}
              {...getOptionProps(item, at)}
              data-disabled={disabled ? "" : undefined}
              aria-disabled={disabled || undefined}
              className={cx(
                "as-orderable-list-item group",
                dragIndex === index && "as-orderable-list-item-dragging",
                dragIndex >= 0 && disabled && "as-orderable-list-item-disabled",
              )}
              onDragEnter={(event) => {
                event.preventDefault();
                list.onDragOver(index, asCoreEvent(event));
              }}
              onDragOver={(event) => {
                event.preventDefault();
                list.onDragOver(index, asCoreEvent(event));
              }}
              onDrop={(event) => {
                event.preventDefault();
                list.onDrop();
              }}
            >
              {dropIndex === index && <div className="as-orderable-list-drop-indicator" />}
              <div className="as-orderable-list-item-content">
                <span
                  className={cx(
                    "as-orderable-list-grip i-as-grip",
                    disabled && "as-orderable-list-grip-disabled",
                  )}
                  draggable={!disabled}
                  aria-hidden="true"
                  // The item would keep the press from starting a drag.
                  onPointerDown={(event) => event.stopPropagation()}
                  onDragStart={(event) => list.onDragStart(index, asCoreEvent(event))}
                  onDragEnd={list.onDragEnd}
                  onClick={(event) => event.stopPropagation()}
                />
                <div
                  className={cx(
                    "as-orderable-list-checkbox",
                    disabled && "as-orderable-list-checkbox-disabled",
                  )}
                >
                  {isOn && <span className="as-orderable-list-check-icon" aria-hidden="true" />}
                </div>
                <div className="as-orderable-list-item-body">
                  {renderLabel ? (
                    renderLabel({ label, value })
                  ) : (
                    <span className="as-orderable-list-item-label">{label}</span>
                  )}
                  {renderExtra?.(value)}
                  <div className="as-orderable-list-item-actions">
                    <Move
                      title={t("UI_TABLE_MOVE_TOP")}
                      icon="i-as-chevron-double-up"
                      onMove={() => list.moveTo(index, 0)}
                    />
                    <Move
                      title={t("UI_TABLE_MOVE_UP")}
                      icon="i-as-chevron-up"
                      onMove={() => list.moveBy(index, -1)}
                    />
                    <Move
                      title={t("UI_TABLE_MOVE_DOWN")}
                      icon="i-as-chevron-down"
                      onMove={() => list.moveBy(index, 1)}
                    />
                    <Move
                      title={t("UI_TABLE_MOVE_BOTTOM")}
                      icon="i-as-chevron-double-down"
                      onMove={() => list.moveTo(index, last)}
                    />
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Move({ title, icon, onMove }: { title: string; icon: string; onMove: () => void }) {
  return (
    <button
      type="button"
      title={title}
      onClick={(event) => {
        // The item around it would be toggled.
        event.stopPropagation();
        onMove();
      }}
    >
      <span className={icon} aria-hidden="true" />
    </button>
  );
}
