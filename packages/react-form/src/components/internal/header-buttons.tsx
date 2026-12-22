import type { MouseEvent } from "react";
import { ignoreHeldEnter } from "@atscript/ui-core/form";
import { useAsLocale } from "../../hooks/use-as-locale";

/** Runs `action` alone: a click on a button in a `<summary>` would open or close the section too. */
const only = (action: (() => void) | undefined) => (event: MouseEvent) => {
  event.preventDefault();
  event.stopPropagation();
  action?.();
};

const removeIcon = <span className="as-field-remove-btn-icon" aria-hidden="true" />;

/** Removes a row of an array. */
export function AsRemoveButton({
  onRemove,
  canRemove,
  removeLabel,
}: {
  onRemove?: () => void;
  canRemove?: boolean;
  removeLabel?: string;
}) {
  const { t } = useAsLocale();
  const label = removeLabel ?? t("UI_REMOVE");
  return (
    <button
      type="button"
      className="as-field-remove-btn"
      disabled={!canRemove}
      aria-label={label}
      title={label}
      onKeyDown={(event) => ignoreHeldEnter(event.nativeEvent)}
      onClick={only(onRemove)}
    >
      {removeIcon}
    </button>
  );
}

/** Unsets an optional field. `label`: the field's, for "Unset City". */
export function AsOptionalClear({ label, onClear }: { label?: string; onClear?: () => void }) {
  const { t } = useAsLocale();
  const unsetField = label && t("UI_FORM_UNSET_FIELD", { field: label });
  return (
    <button
      type="button"
      className="as-field-remove-btn"
      aria-label={unsetField || t("UI_FORM_UNSET_VALUE")}
      title={unsetField || t("UI_FORM_UNSET")}
      onClick={only(onClear)}
    >
      {removeIcon}
    </button>
  );
}

/** Empties a required array: the text "Clear", as the array itself stays. */
export function AsArrayClear({
  label,
  disabled,
  onClear,
}: {
  label?: string;
  disabled?: boolean;
  onClear: () => void;
}) {
  const { t } = useAsLocale();
  return (
    <button
      type="button"
      className="as-optional-clear"
      disabled={disabled}
      aria-label={label ? t("UI_FORM_CLEAR_FIELD", { field: label }) : t("UI_CLEAR")}
      onClick={only(onClear)}
    >
      {t("UI_CLEAR")}
    </button>
  );
}
