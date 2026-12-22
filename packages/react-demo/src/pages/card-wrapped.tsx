import { useState } from "react";
import { AsForm, useAsForm, useAsFormDef } from "@atscript/react-form";
import { PrecisionCapture } from "@atscript/vue-demo/src/client/pages/forms-demo/schemas/card-wrapped.as";
import { DemoPage, FormPreview } from "../components/demo-page";
import { types } from "../components/showcase";

export default function Page() {
  const { def, formData } = useAsFormDef(PrecisionCapture);
  const form = useAsForm({
    def,
    formData,
    firstValidation: "on-submit",
    defaultOpenSections: true,
    onSubmit: (data) => console.log("PrecisionCapture submitted:", data),
  });
  const [bleed, setBleed] = useState(true);
  return (
    <DemoPage
      title="Card-wrapped form"
      lead={
        <>
          A form in the app's own padded card. The lines between its sections reach the edges of the
          card with <code>--as-inset</code>.
        </>
      }
    >
      <button
        type="button"
        data-testid="bleed-toggle"
        className="c8-flat h-fingertip-s px-$m rounded-base font-600 text-callout self-start"
        onClick={() => setBleed(!bleed)}
      >
        {bleed ? "Full-bleed dividers: ON" : "Full-bleed dividers: OFF"}
      </button>
      <div className={`layer-0 border-1 rounded-r2 p-$m ${bleed ? "[--as-inset:1em]" : ""}`}>
        <AsForm form={form} types={types} hideRootTitle data-testid="card-wrapped-form" />
      </div>
      <FormPreview form={form} testId="card-wrapped-preview" />
    </DemoPage>
  );
}
