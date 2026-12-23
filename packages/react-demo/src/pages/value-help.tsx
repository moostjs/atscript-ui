import { useState } from "react";
import { AsForm, useAsForm, useAsFormDef } from "@atscript/react-form";
import { AsRefPicker, AsTable, AsTableRoot, useTableExport } from "@atscript/react-table";
import {
  OfficePickerForm,
  OrderLinesForm,
  VariantPickerForm,
} from "@atscript/vue-demo/src/client/pages/forms-demo/schemas/value-help.as";
import { DemoPage, FormData } from "../components/demo-page";
import { types } from "../components/showcase";
import { useMe } from "../api/me";

// Its reference fields have a dialog to pick from.
const officeTypes = { ...types, ref: AsRefPicker };
const OFFICE = {
  country: "DE" as const,
  city: "MUC",
  cityName: "Munich",
  headOffice: "BER",
  headOfficeName: "Berlin",
};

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
  const office = useAsForm({
    ...useAsFormDef(OfficePickerForm, { value: OFFICE }),
    firstValidation: "on-submit",
  });
  const loaded = useMe() !== undefined;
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
      <h2 className="text-h4 m-0 mt-$l">Picker dialog and codes with their text</h2>
      <p className="text-callout text-current-muted m-0">
        The city opens a dialog listing the country&apos;s cities; the city and the head office read
        as a code with its name.
      </p>
      <AsForm
        form={office}
        types={officeTypes}
        hideRootTitle
        data-testid="value-help-dialog-form"
      />
      <pre
        data-testid="value-help-dialog-preview"
        className="layer-0 border-1 rounded-r2 p-$m text-callout overflow-auto"
      >
        <FormData form={office} />
      </pre>
      <h2 className="text-h4 m-0 mt-$l">Pickers in array rows</h2>
      <AsForm {...lines} types={types} hideRootTitle data-testid="value-help-lines-form" />
      <h2 className="text-h4 m-0 mt-$l">Offices</h2>
      <section data-testid="offices-table" className="flex flex-col gap-$s h-[18em] min-h-0">
        {loaded && (
          <AsTableRoot url="/api/db/tables/offices" limit={10}>
            <AsTable className="flex-1 min-h-0" />
            <OfficesExport />
          </AsTableRoot>
        )}
      </section>
    </DemoPage>
  );
}

/** The table's own export: a code is written with its text. */
function OfficesExport() {
  const { exportRows } = useTableExport();
  const [csv, setCsv] = useState("");
  async function run() {
    const result = await exportRows({ format: "csv" });
    if (result.format === "csv") setCsv(result.csv);
  }
  return (
    <div className="flex flex-col gap-$s">
      <button
        type="button"
        className="scope-primary c8-filled btn self-start"
        onClick={() => void run()}
      >
        Export CSV
      </button>
      {csv && (
        <pre data-testid="offices-export" className="text-callout overflow-auto">
          {csv}
        </pre>
      )}
    </div>
  );
}
