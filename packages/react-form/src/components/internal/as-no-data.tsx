import { useState } from "react";
import { useAsLocale } from "../../hooks/use-as-locale";

export interface AsNoDataProps {
  /** Switches the field on. Without it the field is locked: the placeholder is no button then. */
  onEdit?: () => void;
  /** As high as the control it stands for. */
  kind?: "input" | "textarea";
  "aria-describedby"?: string;
}

/** "Not set", in the place of the input of an optional field. */
export function AsNoData({ onEdit, kind = "input", ...aria }: AsNoDataProps) {
  const { t } = useAsLocale();
  const [hovered, setHovered] = useState(false);
  const active = hovered && !!onEdit;
  return (
    <div
      {...aria}
      className={kind === "textarea" ? "as-no-data-textarea" : "as-no-data"}
      role={onEdit && "button"}
      tabIndex={onEdit && 0}
      data-disabled={onEdit ? undefined : ""}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onClick={onEdit}
      onKeyDown={(event) => {
        if (!onEdit || (event.key !== "Enter" && event.key !== " ")) return;
        // The key belongs to this press: it types nothing into the input that takes the focus.
        event.preventDefault();
        if (!event.repeat) onEdit();
      }}
    >
      <span className="as-no-data-icon" aria-hidden="true">
        <span className={active ? "i-as-field-fill" : "i-as-field-empty"} />
      </span>
      <span className="as-no-data-text">
        {t(active ? "UI_FORM_CLICK_TO_EDIT" : "UI_FORM_NOT_SET")}
      </span>
    </div>
  );
}
