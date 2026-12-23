import { useState } from "react";
import { AsForm, AsRef, useAsFormDef, type AsRefProps } from "@atscript/react-form";
import { VariantPickerForm } from "@atscript/vue-demo/src/client/pages/forms-demo/schemas/value-help.as";
import { DemoPage } from "../components/demo-page";
import { types as defaults } from "../components/showcase";

/** A reference field with a button of its own below the list. */
function RefWithButton(props: AsRefProps) {
  const [seen, setSeen] = useState(false);
  return (
    <AsRef
      {...props}
      renderListEnd={() => (
        <button type="button" onClick={() => setSeen(true)}>
          {seen ? "Seen all" : "See all"}
        </button>
      )}
    />
  );
}

const types = { ...defaults, ref: RefWithButton };

export default function Page() {
  const { def, formData } = useAsFormDef(VariantPickerForm, {
    value: { attribute: "size" } as never,
  });
  return (
    <DemoPage title="A button below the list" lead="What an app adds to the list of a picker.">
      <AsForm def={def} formData={formData} types={types} hideRootTitle />
    </DemoPage>
  );
}
