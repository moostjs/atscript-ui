import { isObjectField } from "@atscript/ui";
import { AsField, AsFieldShell, type TAsComponentProps } from "@atscript/react-form";
import { cardClass } from "./leaves-group";

/** An object as a card: its fields in a layout of our own. */
export function DemoAddressCard(props: TAsComponentProps) {
  const fields = isObjectField(props.field) ? props.field.objectDef.fields : [];
  const show = (name: string) => {
    const field = fields.find((f) => f.name === name);
    return field && <AsField field={field} />;
  };
  return (
    <AsFieldShell {...props} data-testid="demo-address-card">
      <section className={cardClass(props.error, "flex flex-col gap-$s")}>
        {show("street")}
        <div className="grid grid-cols-[2fr_1fr] gap-$s">
          {show("city")}
          {show("zip")}
        </div>
        {show("country")}
      </section>
    </AsFieldShell>
  );
}
DemoAddressCard.readsValue = false;
