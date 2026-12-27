import type { ComponentProps } from "react";
import { variantLabel, type FormUnionVariant } from "@atscript/ui";
import { focusReplacementAfter } from "@atscript/ui-core/form";
import {
  type AsUnionVariant,
  useAsDropdown,
  useAsLocale,
  useAsModelTexts,
  useAsOptionalAddFlow,
} from "../../hooks";
import { cx } from "../../class-names";

/** The label of a union's variant, in the app's language. */
export function useVariantLabel(): (variant: FormUnionVariant) => string {
  const { t } = useAsLocale();
  const modelT = useAsModelTexts();
  return (variant) => variantLabel(variant, t, modelT);
}

/** Next to the label of a union: which variant it holds, and a menu to switch it. */
export function AsVariantPicker({
  variant: { variants, currentIndex, changeVariant },
  path,
  disabled,
  control,
}: {
  variant: AsUnionVariant;
  /** The path of the union: the section of the variant picked is opened. */
  path: string;
  disabled?: boolean;
  /** Attributes of the button, where it is the control of the field: a fixed value has no input. */
  control?: ComponentProps<"button"> | undefined;
}) {
  const { t } = useAsLocale();
  const labelOf = useVariantLabel();
  const { ref, isOpen, toggle, select } = useAsDropdown<HTMLDivElement>({ locked: disabled });
  const { openingSection } = useAsOptionalAddFlow({ path });
  const current = variants[currentIndex];
  // The rows of the menu are numbered ("2. Card"), the button says the name alone.
  const name = current ? labelOf(current).replace(/^\d+\.\s+/, "") : "";
  function pick(index: number) {
    const change = openingSection(() => changeVariant(index));
    // Two renders: the variant, then its open section.
    void focusReplacementAfter(change, ref.current, ".as-variant-trigger", 2);
  }
  return (
    <div ref={ref} className="as-dropdown">
      <button
        {...control}
        type="button"
        className="as-variant-trigger"
        disabled={disabled}
        aria-expanded={isOpen}
        title={t("UI_FORM_SWITCH_TYPE", { type: name })}
        onClick={toggle}
      >
        <span className="as-variant-trigger-text">{name || t("UI_FORM_SWITCH")}</span>
        <span className="as-variant-trigger-caret i-as-chevron-down" aria-hidden="true" />
      </button>
      {isOpen && (
        <VariantMenu
          variants={variants}
          current={currentIndex}
          onPick={(index) => select(() => pick(index))}
        />
      )}
    </div>
  );
}

/** The menu of a union's variants, inside an open `as-dropdown`. */
export function VariantMenu({
  variants,
  current,
  onPick,
}: {
  variants: readonly FormUnionVariant[];
  current?: number;
  onPick: (index: number) => void;
}) {
  const labelOf = useVariantLabel();
  return (
    <div className="as-dropdown-menu">
      {variants.map((variant, index) => (
        <button
          // The variants of a union are fixed.
          key={index}
          type="button"
          className={cx("as-dropdown-item", index === current && "as-dropdown-item--active")}
          onClick={() => onPick(index)}
        >
          {labelOf(variant)}
        </button>
      ))}
    </div>
  );
}
