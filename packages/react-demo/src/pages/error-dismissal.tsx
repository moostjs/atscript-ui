import { useState } from "react";
import { AsForm, useAsForm, useAsFormDef } from "@atscript/react-form";
import { ErrorDismissalForm } from "@atscript/vue-demo/src/client/pages/forms-demo/schemas/error-dismissal.as";
import { DemoPage, FormPreview } from "../components/demo-page";
import { types } from "../components/showcase";

const buttonClass = "c8-flat h-fingertip-s px-$m rounded-base font-600 text-callout";

export default function Page() {
  const { def, formData } = useAsFormDef(ErrorDismissalForm);
  const [errors, setErrors] = useState<Record<string, string>>();
  const [loading, setLoading] = useState(false);
  // The changes the form reported, shown below it.
  const [changes, setChanges] = useState<string[]>([]);
  const form = useAsForm({
    def,
    formData,
    errors,
    loading,
    firstValidation: "on-submit",
    onChange: (type, path, value) =>
      setChanges((before) => [...before, `${type} ${path} ${JSON.stringify(value)}`]),
    onSubmit: (data) => console.log("ErrorDismissalForm submitted:", data),
  });
  return (
    <DemoPage
      title="Error dismissal & loading"
      lead={
        <>
          An error of the server hides when its field is edited, the one of the form (
          <code>__form</code>) with a button. A new <code>errors</code> object shows them again.
        </>
      }
    >
      <div className="flex flex-wrap gap-$s">
        <button
          type="button"
          data-testid="trigger-form-error"
          className={buttonClass}
          onClick={() =>
            setErrors({ __form: "Server-side rejection: that email is already taken" })
          }
        >
          Trigger __form error
        </button>
        <button
          type="button"
          data-testid="trigger-leaf-error"
          className={buttonClass}
          onClick={() => setErrors({ email: "Already used" })}
        >
          Trigger leaf error
        </button>
        <button
          type="button"
          data-testid="trigger-roles-error"
          className={buttonClass}
          onClick={() => setErrors({ roles: "Role not allowed" })}
        >
          Trigger roles error
        </button>
        <button
          type="button"
          data-testid="clear-errors"
          className={buttonClass}
          onClick={() => setErrors(undefined)}
        >
          Clear errors
        </button>
        <button
          type="button"
          data-testid="toggle-loading"
          className={buttonClass}
          onClick={() => setLoading(!loading)}
        >
          {loading ? "Stop loading" : "Toggle loading"}
        </button>
      </div>
      <AsForm form={form} types={types} hideRootTitle />
      <ul data-testid="changes" className="text-callout m-0">
        {changes.map((change, index) => (
          <li key={index}>{change}</li>
        ))}
      </ul>
      <FormPreview form={form} />
    </DemoPage>
  );
}
