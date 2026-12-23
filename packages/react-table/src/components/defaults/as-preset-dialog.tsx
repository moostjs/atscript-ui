import { Fragment, useId, useRef, type RefObject } from "react";
import { Dialog } from "radix-ui";
import { isComposing } from "@atscript/react-form";
import { useAsLocale } from "@atscript/react-form/locale";
import { cx } from "../../class-names";
import { useAsPresetManager, useTableState } from "../../hooks";
import { AsDialog, CloseButton } from "../internal/as-dialog";
import { AspectChips } from "../internal/preset-aspects";

type Manager = ReturnType<typeof useAsPresetManager>;
type Row = Manager["sections"][number]["rows"][number];

/** Renames, shares and deletes the presets of the table, and chooses the default: all with "Save". */
export function AsPresetDialog() {
  const open = useTableState((state) => state.preset.dialogOpen);
  const manager = useAsPresetManager();
  const search = useRef<HTMLInputElement>(null);
  return (
    <AsDialog
      open={open}
      onClose={manager.discard}
      overlayClassName="as-preset-dialog-overlay"
      className="as-preset-dialog-content"
      firstFocus={() => search.current}
      // It ends the renaming first.
      onEscapeKeyDown={(event) => manager.editingId !== null && event.preventDefault()}
    >
      <Presets manager={manager} searchRef={search} />
    </AsDialog>
  );
}

interface PresetsProps {
  manager: Manager;
  searchRef: RefObject<HTMLInputElement | null>;
}

function Presets({ manager, searchRef }: PresetsProps) {
  const { t } = useAsLocale();
  const { search, sections, matchCount, isDirty, saving, errorText } = manager;
  const legend = [
    ["i-as-pin", "UI_PRESET_LEGEND_DEFAULT"],
    ["i-as-star", "UI_PRESET_LEGEND_FAVORITE"],
    ["i-as-eye-off", "UI_PRESET_LEGEND_PUBLIC"],
    ["i-as-trash", "UI_PRESET_LEGEND_DELETE"],
  ] as const;
  const group = useId();
  return (
    <>
      <header className="as-preset-dialog-header">
        <Dialog.Title className="as-preset-dialog-title">
          {t("UI_PRESET_DIALOG_TITLE")}
        </Dialog.Title>
        <Dialog.Description className="as-sr-only">
          {t("UI_PRESET_DIALOG_DESCRIPTION")}
        </Dialog.Description>
        <span className="as-preset-dialog-counter">{manager.counterText}</span>
        <CloseButton className="as-preset-dialog-close" />
      </header>
      <div className="as-preset-dialog-toolbar">
        <div className="as-preset-dialog-search">
          <span className="i-as-search as-preset-dialog-search-icon" aria-hidden="true" />
          <input
            ref={searchRef}
            type="search"
            className="as-preset-dialog-search-input"
            value={search}
            placeholder={t("UI_PRESET_SEARCH")}
            onChange={(event) => manager.set({ search: event.target.value })}
          />
        </div>
        <div className="as-preset-dialog-legend">
          {legend.map(([icon, text]) => (
            <span key={text} className="as-preset-dialog-legend-item">
              <span className={cx(icon, "as-preset-dialog-legend-icon")} aria-hidden="true" />
              <span>{t(text)}</span>
            </span>
          ))}
        </div>
      </div>
      <div className="as-preset-dialog-body">
        {matchCount === 0 && (
          <p className="as-preset-dialog-empty">{t("UI_PRESET_NO_MATCH", { query: search })}</p>
        )}
        {sections.map((section) => (
          <Fragment key={section.kind}>
            <div className="as-preset-dialog-section-header">{section.label}</div>
            {section.rows.map((row) => (
              <PresetRow key={row.id} row={row} manager={manager} group={group} />
            ))}
          </Fragment>
        ))}
      </div>
      <footer className="as-preset-dialog-footer">
        <div className="as-preset-dialog-footer-status">
          {errorText ? (
            <span className="as-preset-dialog-footer-error" role="alert">
              {errorText}
            </span>
          ) : (
            isDirty && (
              <span className="as-preset-dialog-footer-unsaved">
                <span className="as-preset-dialog-footer-unsaved-dot" aria-hidden="true" />
                {t("UI_PRESET_UNSAVED")}
              </span>
            )
          )}
        </div>
        <div className="as-preset-dialog-footer-actions">
          <button type="button" className="as-preset-dialog-footer-close" onClick={manager.discard}>
            {t("UI_CANCEL")}
          </button>
          <button
            type="button"
            className="as-preset-dialog-footer-save"
            disabled={!isDirty || saving}
            onClick={() => void manager.save()}
          >
            {t(saving ? "UI_PRESET_SAVING" : "UI_SAVE")}
          </button>
        </div>
      </footer>
    </>
  );
}

interface PresetRowProps {
  row: Row;
  manager: Manager;
  /** The name of the radio buttons. */
  group: string;
}

function PresetRow({ row, manager, group }: PresetRowProps) {
  const { t } = useAsLocale();
  const { id, kind } = row;
  const isActive = id === manager.activeId;
  const isDefault = id === manager.defaultId;
  const isFavorite = manager.favoriteIds.has(id);
  const isDeleted = manager.deletedIds.has(id);
  const publicTitle =
    kind === "owned"
      ? t(row.isPublic ? "UI_PRESET_PUBLIC" : "UI_PRESET_PRIVATE")
      : t("UI_PRESET_SHARED_PUBLIC");
  return (
    <div className="as-preset-dialog-row" data-deleted={isDeleted ? "" : undefined}>
      <input
        type="radio"
        name={group}
        className="as-preset-dialog-row-active"
        value={id}
        checked={isActive}
        title={t(isActive ? "UI_PRESET_WILL_APPLY" : "UI_PRESET_CLICK_TO_APPLY")}
        onChange={() => manager.set({ activeId: id })}
      />
      <Toggle
        className="as-preset-dialog-row-default"
        icon={isDefault ? "i-as-pin-filled" : "i-as-pin"}
        on={isDefault}
        title={t(isDefault ? "UI_PRESET_DEFAULT" : "UI_PRESET_CLICK_TO_PIN")}
        onToggle={() => manager.toggleDefault(id)}
      />
      {/* The user's own and the system's are in the picker anyway. */}
      {kind === "public" ? (
        <Toggle
          className="as-preset-dialog-row-fav"
          icon={isFavorite ? "i-as-star-filled" : "i-as-star"}
          on={isFavorite}
          title={t(isFavorite ? "UI_PRESET_FAVORITED" : "UI_PRESET_CLICK_TO_FAVORITE")}
          onToggle={() => manager.toggleFavorite(id)}
        />
      ) : (
        <span className="as-preset-dialog-row-fav-spacer" aria-hidden="true" />
      )}
      <div className="as-preset-dialog-row-label">
        <Label row={row} manager={manager} isDeleted={isDeleted} />
      </div>
      <span className="as-preset-dialog-row-owner">
        {kind === "owned" ? (
          <span className="as-preset-dialog-row-owner-self">{t("UI_PRESET_OWNER_YOU")}</span>
        ) : (
          row.ownerLabel
        )}
      </span>
      <div className="as-preset-dialog-aspect-strip">
        <AspectChips aspects={row.aspects} className="as-preset-dialog-aspect-chip" />
      </div>
      {manager.canTogglePublic(row) ? (
        <Toggle
          className="as-preset-dialog-row-public-toggle"
          icon={row.isPublic ? "i-as-eye" : "i-as-eye-off"}
          on={row.isPublic}
          title={publicTitle}
          onToggle={() => manager.togglePublic(id)}
        />
      ) : kind === "public" ? (
        <span className="as-preset-dialog-row-public-indicator" title={publicTitle}>
          <span className="i-as-eye" aria-hidden="true" />
        </span>
      ) : (
        <span className="as-preset-dialog-row-public-spacer" aria-hidden="true" />
      )}
      {kind === "owned" ? (
        <Toggle
          className="as-preset-dialog-row-delete"
          icon="i-as-trash"
          on={isDeleted}
          title={t(isDeleted ? "UI_PRESET_MARKED_DELETE" : "UI_PRESET_MARK_DELETE")}
          onToggle={() => manager.toggleDeleted(id)}
        />
      ) : (
        <span className="as-preset-dialog-row-delete-spacer" aria-hidden="true" />
      )}
    </div>
  );
}

interface ToggleProps {
  className: string;
  icon: string;
  on: boolean;
  title: string;
  onToggle: () => void;
}

const Toggle = ({ className, icon, on, title, onToggle }: ToggleProps) => (
  <button
    type="button"
    className={className}
    data-on={on ? "" : undefined}
    aria-pressed={on}
    title={title}
    onClick={onToggle}
  >
    <span className={icon} aria-hidden="true" />
  </button>
);

/** Selects the name when its input comes. */
function selectAll(input: HTMLInputElement | null) {
  input?.focus();
  input?.select();
}

function Label({
  row,
  manager,
  isDeleted,
}: Omit<PresetRowProps, "group"> & { isDeleted: boolean }) {
  const { t } = useAsLocale();
  const pending = row.pendingLabel ? "" : undefined;
  if (manager.editingId === row.id) {
    return (
      <input
        ref={selectAll}
        type="text"
        className="as-preset-dialog-row-rename"
        value={manager.editingValue}
        onChange={(event) => {
          manager.set({ editingValue: event.target.value });
          manager.stageRename();
        }}
        onKeyDown={(event) => {
          if (isComposing(event) || (event.key !== "Enter" && event.key !== "Escape")) return;
          event.preventDefault();
          manager.endRename();
        }}
        onBlur={manager.endRename}
      />
    );
  }
  if (row.kind !== "owned" || isDeleted) {
    return (
      <span className="as-preset-dialog-row-label-text" data-pending={pending}>
        {row.label}
      </span>
    );
  }
  return (
    <span
      className="as-preset-dialog-row-label-text as-preset-dialog-row-label-text-editable"
      data-pending={pending}
      title={t(row.pendingLabel ? "UI_PRESET_RENAME_PENDING" : "UI_PRESET_CLICK_TO_RENAME")}
      onMouseDown={(event) => {
        // The press would take the focus from the input it opens.
        event.preventDefault();
        manager.startRename(row);
      }}
    >
      {row.label}
    </span>
  );
}
