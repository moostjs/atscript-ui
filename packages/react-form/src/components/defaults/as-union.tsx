import { useRef } from "react";
import { emptiedValue, isFieldRequired, resolveComponent } from "@atscript/ui";
import { focusNewFocusableAfter, ignoreEnterUntilReleased } from "@atscript/ui-core/form";
import { cx } from "../../hooks/class-names";
import { useAsDropdown, useAsOptionalAddFlow } from "../../hooks/use-as-focus";
import { useAsLocale } from "../../hooks/use-as-locale";
import { useAsUnion } from "../../hooks/use-as-structures";
import { useAsTypeMap } from "../../hooks/use-as-tree";
import { AsFieldScope } from "../as-field-scope";
import { lockedOf } from "../internal/as-structure";
import { VariantMenu } from "../internal/as-variant-picker";
import { hiddenStyle } from "../internal/hidden-style";
import type { TAsComponentProps, TAsFieldComponent } from "../types";

/** A union: the component of the variant it holds, which offers the switch to another one. */
export function AsUnion(props: TAsComponentProps) {
  const { field, optional, readonly, className } = props;
  const union = useAsUnion(props);
  const { types, components } = useAsTypeMap();
  const { innerField, currentIndex, position } = union;
  const name = props.title ?? props.label ?? props.name;
  if (optional && !union.isSet && !union.editing) {
    return <NoVariant {...props} name={name} union={union} />;
  }
  const Variant =
    innerField &&
    (resolveComponent(innerField, { components, types }) as TAsFieldComponent | undefined);
  if (!Variant) return null;
  const required = isFieldRequired(field, { readonly: !!readonly, variant: innerField });
  return (
    <AsFieldScope position={position}>
      <Variant
        // Another variant is another component, also when both are of one type.
        key={currentIndex}
        {...props}
        className={cx(className, required && "required")}
        field={innerField}
        type={innerField.type}
        // Emptied, an optional union is not set; a required one holds what its variant does.
        emptiedValue={optional ? undefined : emptiedValue(innerField)}
        required={required}
        title={name}
      />
    </AsFieldScope>
  );
}

/** An optional union without a value: "Add …", with a menu if there is a choice. */
function NoVariant(
  props: TAsComponentProps & { name: string; union: ReturnType<typeof useAsUnion> },
) {
  const { name, path, className, hidden, error, errorId, description } = props;
  const { variants, changeVariant } = props.union;
  const { t } = useAsLocale();
  const { ref: menuRef, isOpen, toggle, select } = useAsDropdown<HTMLDivElement>();
  const { openingSection } = useAsOptionalAddFlow({ path });
  const root = useRef<HTMLDivElement>(null);
  const hasChoice = variants.length > 1;

  function pick(variant: number) {
    ignoreEnterUntilReleased();
    const add = openingSection(() => changeVariant(variant));
    // Two renders: the variant, then its open section.
    void focusNewFocusableAfter(add, replacementOf(root.current), 2);
  }

  const button = (
    <button
      type="button"
      className="as-object-empty-add"
      disabled={lockedOf(props)}
      aria-expanded={hasChoice ? isOpen : undefined}
      aria-describedby={error ? errorId : undefined}
      onClick={hasChoice ? toggle : () => pick(0)}
    >
      <span className="i-as-field-fill as-object-empty-add-icon" aria-hidden="true" />
      {t("UI_FORM_ADD", { item: name })}
    </button>
  );
  return (
    <div
      ref={root}
      className={cx("as-object-empty as-grid-item", className)}
      style={hiddenStyle(hidden)}
    >
      {hasChoice ? (
        <div ref={menuRef} className="as-dropdown">
          {button}
          {isOpen && (
            <VariantMenu variants={variants} onPick={(variant) => select(() => pick(variant))} />
          )}
        </div>
      ) : (
        button
      )}
      {description && <p className="as-collapsible-description">{description}</p>}
      {error && (
        <div id={errorId} className="as-collapsible-error" role="alert">
          {error}
        </div>
      )}
    </div>
  );
}

/** What stands in the page where `element` stood, once React has replaced it. */
function replacementOf(element: HTMLElement | null): () => HTMLElement | null {
  const before = element?.previousElementSibling;
  const parent = element?.parentElement;
  return () => {
    if (element?.isConnected) return element;
    return (before ? before.nextElementSibling : parent?.firstElementChild) as HTMLElement | null;
  };
}
