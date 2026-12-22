import { useState } from "react";
import { AsForm, useAsForm, useAsFormDef } from "@atscript/react-form";
import {
  OrderLinesForm,
  VariantPickerForm,
} from "@atscript/vue-demo/src/client/pages/forms-demo/schemas/value-help.as";
import { DemoPage, FormData } from "../components/demo-page";
import { types } from "../components/showcase";

export default function Page() {
  // Every committed edit, in order: a pick commits its field and each field it fills.
  const [changes, setChanges] = useState<string[]>([]);
  const variant = useAsFormDef(VariantPickerForm, { value: { attribute: "size" } as never });
  const form = useAsForm({
    ...variant,
    firstValidation: "on-submit",
    onChange: (type, path) => setChanges((before) => [...before, `${type}:${path}`]),
    onSubmit: (data) => console.log("VariantPickerForm submitted:", data),
  });
  const lines = useAsFormDef(OrderLinesForm, {
    value: { lines: [{ size: "S" }, { size: "M" }, { size: "L" }] } as never,
  });
  return (
    <DemoPage
      title="Value help"
      lead="A picker narrowed by another field of the form, picks that fill other fields, and a dropdown listing a small dictionary."
    >
      <AsForm form={form} types={types} hideRootTitle data-testid="value-help-form" />
      <details open className="mt-$l layer-0 border-1 rounded-r2 p-$m text-callout">
        <summary className="cursor-pointer font-600 text-current-muted">Form data preview</summary>
        <pre data-testid="value-help-preview" className="mt-$s overflow-auto text-callout">
          <FormData form={form} />
        </pre>
        <pre data-testid="value-help-changes" className="mt-$s overflow-auto text-callout">
          {changes.join("\n")}
        </pre>
      </details>
      <h2 className="text-h4 m-0 mt-$l">Pickers in array rows</h2>
      <AsForm {...lines} types={types} hideRootTitle data-testid="value-help-lines-form" />
    </DemoPage>
  );
}
