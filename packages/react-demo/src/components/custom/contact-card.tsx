import { isObjectField } from "@atscript/ui";
import {
  AsFieldScope,
  AsFieldShell,
  AsIterator,
  useAsUnion,
  type TAsComponentProps,
} from "@atscript/react-form";
import { cardClass, leavesGroup } from "./leaves-group";

function iconFor(label: string): string {
  if (/email/i.test(label)) return "✉";
  if (/phone/i.test(label)) return "☎";
  if (/person/i.test(label)) return "👤";
  return "•";
}

/** A union with a card per variant instead of a menu, and the fields of the one it holds. */
export function DemoContactCard(props: TAsComponentProps) {
  const { disabled, onBlur, inputId, title, label } = props;
  const { variants, currentIndex, changeVariant, innerField, position } = useAsUnion(props.field);
  return (
    <AsFieldShell {...props} data-testid="demo-contact-card">
      <section
        className={cardClass(props.error, "flex flex-col gap-$m")}
        onBlur={leavesGroup(onBlur)}
      >
        <div
          className="grid grid-cols-3 gap-$s"
          role="radiogroup"
          aria-label={title || label || "Contact method"}
        >
          {variants.map((variant, index) => (
            <button
              key={variant.label}
              id={index === 0 ? inputId : undefined}
              type="button"
              role="radio"
              className={`demo-contact-variant appearance-none flex flex-col items-center justify-center gap-$xs px-$s py-$m min-h-[5em] rounded-r0 cursor-pointer transition-colors duration-120 disabled-soft current-outline-hl focus-visible:outline focus-visible:i8-apply-outline ${index === currentIndex ? "scope-primary c8-filled" : "c8-outlined"}`}
              aria-checked={index === currentIndex}
              disabled={disabled}
              onClick={() => index !== currentIndex && changeVariant(index)}
            >
              <span className="text-h3 leading-[1]" aria-hidden="true">
                {iconFor(variant.label)}
              </span>
              <span className="text-callout font-500">{variant.label}</span>
            </button>
          ))}
        </div>
        {innerField && isObjectField(innerField) && (
          <div className="flex flex-col gap-$s border-t-1 border-dashed border-current/20 pt-$m">
            <AsFieldScope position={position}>
              <AsIterator def={innerField.objectDef} />
            </AsFieldScope>
          </div>
        )}
      </section>
    </AsFieldShell>
  );
}
DemoContactCard.readsValue = false;
