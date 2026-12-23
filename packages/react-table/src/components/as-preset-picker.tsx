import { Fragment, useId, useRef } from "react";
import { DropdownMenu } from "radix-ui";
import { isComposing } from "@atscript/react-form";
import { useAsLocale } from "@atscript/react-form/locale";
import { ASPECT_LABELS } from "@atscript/ui-table";
import { cx } from "../class-names";
import { useAsPresetPicker, useTableState, type UseAsPresetPickerReturn } from "../hooks";
import { AsMenu } from "./internal/as-menu";
import { AsPopover } from "./internal/as-popover";
import { ASPECT_ICONS, AspectChips } from "./internal/preset-aspects";

/**
 * The button with the name of the table's preset, and the menu that applies, saves and resets
 * presets. Nothing in a table without presets, so a toolbar may always have it.
 */
export function AsPresetPicker() {
  const available = useTableState((state) => state.preset.available);
  return available ? <Available /> : null;
}

function Available() {
  const picker = useAsPresetPicker();
  const isDirty = useTableState((state) => state.preset.isDirty);
  const button = useRef<HTMLButtonElement>(null);
  const id = useId();
  const { open, saveAs, activeLabel } = picker;
  return (
    <>
      <AsMenu
        open={open && !saveAs.open}
        onOpenChange={(next) => picker.set({ open: next })}
        className="as-preset-picker-menu"
        align="start"
        trigger={
          <button ref={button} type="button" className="as-preset-picker-trigger">
            <span className="as-preset-picker-trigger-label">{activeLabel}</span>
            {isDirty && <span className="as-preset-picker-trigger-dirty">*</span>}
            <span
              className="as-preset-picker-trigger-chevron i-as-chevron-down"
              aria-hidden="true"
            />
          </button>
        }
      >
        <Sections picker={picker} />
        <Entries picker={picker} isDirty={isDirty} />
      </AsMenu>
      <AsPopover
        open={open && saveAs.open}
        // "Cancel" goes back to the menu; Escape and a press outside close that too.
        onClose={() => {
          picker.set({ open: false });
          picker.cancelSaveAs();
        }}
        button={button}
        id={id}
        className="as-preset-picker-popover"
        labelledBy={`${id}-title`}
        align="start"
      >
        <SaveAs picker={picker} titleId={`${id}-title`} />
      </AsPopover>
    </>
  );
}

function Sections({ picker }: { picker: UseAsPresetPickerReturn }) {
  const activeId = useTableState((state) => state.preset.activeId);
  return picker.sections
    .filter((section) => section.items.length > 0)
    .map((section, index) => (
      <Fragment key={section.kind}>
        {index > 0 && <Separator />}
        <div className="as-preset-picker-section">
          {section.showHeader && (
            <div className="as-preset-picker-section-header">{section.label}</div>
          )}
          {section.items.map((item) => (
            <DropdownMenu.Item
              key={item.id}
              className="as-preset-picker-item"
              data-active={item.id === activeId ? "" : undefined}
              onSelect={() => picker.applyPreset(item.id)}
            >
              <span className="as-preset-picker-item-active i-as-check" aria-hidden="true" />
              <span className="as-preset-picker-item-label">{item.label}</span>
              {item.meta && <span className="as-preset-picker-item-meta">{item.meta}</span>}
              <span className="as-preset-picker-item-aspects">
                <AspectChips aspects={item.aspects} className="as-preset-picker-item-aspect-chip" />
              </span>
            </DropdownMenu.Item>
          ))}
        </div>
      </Fragment>
    ));
}

const Separator = () => <DropdownMenu.Separator className="as-preset-picker-separator" />;

const Failed = ({ picker }: { picker: UseAsPresetPickerReturn }) =>
  picker.errorText && (
    <div className="as-preset-picker-error" role="alert">
      {picker.errorText}
    </div>
  );

function Entries({ picker, isDirty }: { picker: UseAsPresetPickerReturn; isDirty: boolean }) {
  const { t } = useAsLocale();
  const dropped = useTableState((state) => state.preset.droppedFields);
  return (
    <>
      <Separator />
      {dropped && (
        <p className="as-preset-picker-note" role="note">
          {t("UI_PRESET_FIELDS_UNAVAILABLE")}
        </p>
      )}
      <Failed picker={picker} />
      {picker.canSave && (
        <Entry
          icon="i-as-check"
          label={t("UI_SAVE")}
          hint="S"
          className="as-preset-picker-action-primary"
          onSelect={() => void picker.saveActive()}
        />
      )}
      <Entry
        icon="i-as-plus"
        label={t("UI_PRESET_SAVE_AS")}
        hint="A"
        onSelect={(event) => {
          // The form takes the place of the menu.
          event.preventDefault();
          picker.openSaveAs();
        }}
      />
      {isDirty && (
        <Entry
          icon="i-as-refresh"
          label={t("UI_PRESET_RESET")}
          hint="R"
          onSelect={picker.resetActive}
        />
      )}
      <Separator />
      <Entry icon="i-as-settings" label={t("UI_PRESET_MANAGE")} onSelect={picker.openManager} />
    </>
  );
}

interface EntryProps {
  icon: string;
  label: string;
  hint?: string | undefined;
  className?: string | undefined;
  onSelect: (event: Event) => void;
}

const Entry = ({ icon, label, hint, className, onSelect }: EntryProps) => (
  <DropdownMenu.Item className={cx("as-preset-picker-action", className)} onSelect={onSelect}>
    <span className={cx("as-preset-picker-action-icon", icon)} aria-hidden="true" />
    <span className="as-preset-picker-action-label">{label}</span>
    {hint && <kbd className="as-kbd">{hint}</kbd>}
  </DropdownMenu.Item>
);

/** The name of a new preset, and what it holds. */
function SaveAs({ picker, titleId }: { picker: UseAsPresetPickerReturn; titleId: string }) {
  const { t } = useAsLocale();
  const { saveAs } = picker;
  const available = useTableState((state) => state.preset.availableAspects);
  const residual = useTableState((state) => state.residualFilters.length > 0);
  const inputId = useId();
  return (
    <div className="as-preset-picker-popover-inner">
      <h3 id={titleId} className="as-preset-picker-popover-title">
        {t("UI_PRESET_SAVE_AS_TITLE")}
      </h3>
      <div className="as-preset-picker-popover-body">
        <div className="as-preset-picker-popover-field">
          <label className="as-preset-picker-popover-label" htmlFor={inputId}>
            {t("UI_PRESET_NAME")}
          </label>
          <input
            id={inputId}
            type="text"
            className="as-preset-picker-popover-input"
            value={saveAs.label}
            // The name it starts with is there to be replaced.
            onFocus={(event) => event.target.select()}
            onChange={(event) => saveAs.set({ label: event.target.value })}
            onKeyDown={(event) => {
              if (event.key !== "Enter" || isComposing(event)) return;
              event.preventDefault();
              void picker.commitSaveAs();
            }}
          />
        </div>
        <div className="as-preset-picker-popover-aspects">
          <span className="as-preset-picker-popover-label">{t("UI_PRESET_SAVE_ASPECTS")}</span>
          {available.map((aspect) => (
            <label key={aspect} className="as-preset-picker-popover-aspect">
              <input
                type="checkbox"
                checked={saveAs.aspects[aspect] === true}
                onChange={(event) => picker.toggleAspect(aspect, event.target.checked)}
              />
              <span
                className={cx(ASPECT_ICONS[aspect], "as-preset-picker-popover-aspect-icon")}
                aria-hidden="true"
              />
              {t(ASPECT_LABELS[aspect])}
            </label>
          ))}
        </div>
        {residual && (
          <p className="as-preset-picker-popover-note">{t("UI_PRESET_RESIDUAL_NOT_SAVED")}</p>
        )}
        {picker.canPublish && (
          <>
            <div className="as-preset-picker-popover-separator" />
            <label className="as-preset-picker-popover-public">
              <input
                type="checkbox"
                checked={saveAs.public}
                onChange={(event) => saveAs.set({ public: event.target.checked })}
              />
              <span
                className="i-as-eye-off as-preset-picker-popover-aspect-icon"
                aria-hidden="true"
              />
              {t("UI_PRESET_MAKE_PUBLIC")}
            </label>
          </>
        )}
      </div>
      <Failed picker={picker} />
      <div className="as-preset-picker-popover-footer">
        <button
          type="button"
          className="as-preset-picker-popover-cancel"
          onClick={picker.cancelSaveAs}
        >
          {t("UI_CANCEL")}
        </button>
        <button
          type="button"
          className="as-preset-picker-popover-save"
          disabled={!saveAs.label.trim()}
          onClick={() => void picker.commitSaveAs()}
        >
          {t("UI_SAVE")}
        </button>
      </div>
    </div>
  );
}
