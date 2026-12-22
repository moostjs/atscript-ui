import { useState } from "react";
import {
  AsForm,
  createAsNestedSectionsStore,
  useAsForm,
  useAsFormDef,
  useAsNestedSections,
} from "@atscript/react-form";
import { CompanySettings } from "@atscript/vue-demo/src/client/pages/forms-demo/schemas/company-settings.as";
import { DemoPage, FormPreview } from "../components/demo-page";
import { types } from "../components/showcase";

const buttonClass = "c8-flat h-fingertip-s px-$m rounded-base font-600 text-callout";

export default function Page() {
  const { def, formData } = useAsFormDef(CompanySettings);
  // The page has the open sections, so its own buttons reach them.
  const [sections] = useState(() => createAsNestedSectionsStore());
  const { allOpen, expandAll, collapseAll } = useAsNestedSections(sections);
  const form = useAsForm({
    def,
    formData,
    sections,
    firstValidation: "on-submit",
    onSubmit: (data) => console.log("CompanySettings submitted:", data),
  });
  return (
    <DemoPage
      title="Company Settings"
      lead="Each nested struct is a collapsible section. Click a header to fold it."
      aside={
        <div className="flex gap-$xs shrink-0 mt-$xxs">
          <button
            type="button"
            data-testid="expand-all-btn"
            className={buttonClass}
            disabled={allOpen}
            onClick={expandAll}
          >
            Expand all
          </button>
          <button
            type="button"
            data-testid="collapse-all-btn"
            className={buttonClass}
            onClick={collapseAll}
          >
            Collapse all
          </button>
        </div>
      }
    >
      <AsForm form={form} types={types} hideRootTitle data-testid="nested-collapsible-form" />
      <FormPreview form={form} testId="nested-collapsible-preview" />
    </DemoPage>
  );
}
