import { variantLabel, type FormUnionVariant } from "@atscript/ui";
import { cx } from "../../hooks/class-names";
import type { AsUnionVariant } from "../../hooks/context";
import { useAsDropdown } from "../../hooks/use-as-focus";
import { useAsLocale } from "../../hooks/use-as-locale";
import { useAsModelTexts } from "../../hooks/use-as-model-texts";

/** The label of a union's variant, in the app's language. */
export function useVariantLabel(): (variant: FormUnionVariant) => string {
  const { t } = useAsLocale();
  const modelT = useAsModelTexts();
  return (variant) => variantLabel(variant, t, modelT);
}

/** Next to the label of a union: which variant it holds, and a menu to switch it. */
export function AsVariantPicker({
  variant: { variants, currentIndex, changeVariant },
  disabled,
}: {
  variant: AsUnionVariant;
  disabled?: boolean;
}) {
  const { t } = useAsLocale();
  const labelOf = useVariantLabel();
  const { ref, isOpen, toggle, select } = useAsDropdown<HTMLDivElement>();
  const current = variants[currentIndex];
  // The rows of the menu are numbered ("2. Card"), the button says the name alone.
  const name = current ? labelOf(current).replace(/^\d+\.\s+/, "") : "";
  return (
    <div ref={ref} className="as-dropdown">
      <button
        type="button"
        className="as-variant-trigger"
        disabled={disabled}
        aria-expanded={isOpen}
        title={t("UI_FORM_SWITCH_TYPE", { type: name })}
        onClick={toggle}
      >
        {name || t("UI_FORM_SWITCH")}
      </button>
      {isOpen && (
        <VariantMenu
          variants={variants}
          current={currentIndex}
          onPick={(index) => select(() => changeVariant(index))}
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
