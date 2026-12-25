import type { ReactNode, Ref } from "react";
import { useAsUnionVariant } from "../../hooks";
import { AsCollapsible } from "../as-collapsible";
import type { AsComponentProps } from "../types";
import { AsVariantPicker } from "./as-variant-picker";

export const lockedOf = ({ disabled, readonly }: AsComponentProps) => !!disabled || !!readonly;

/** The section of an object, an array or a tuple, from the props of its field. */
export function AsStructure({
  props,
  ref,
  ...section
}: {
  props: AsComponentProps;
  ref: Ref<HTMLDetailsElement>;
  onAdd: () => void;
  defaultOpen: boolean;
  badges?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
}) {
  const variant = useAsUnionVariant();
  const locked = lockedOf(props);
  return (
    <AsCollapsible
      {...section}
      ref={ref}
      className={props.className}
      title={props.title}
      arrayIndex={props.arrayIndex}
      description={props.description}
      level={props.level ?? 0}
      optional={props.optional}
      optionalEnabled={props.isSet}
      locked={locked}
      path={props.path}
      error={props.error}
      errorId={props.errorId}
      hidden={props.hidden}
      isDirty={props.isDirty}
      titleExtras={
        variant &&
        variant.variants.length > 1 && (
          <AsVariantPicker variant={variant} path={props.path} disabled={locked} />
        )
      }
    />
  );
}
