import { useState } from "react";
import { AsForm, useAsFormDef } from "@atscript/react-form";
import { AltActionsForm } from "@atscript/vue-demo/src/client/pages/forms-demo/schemas/alt-actions.as";
import { DemoPage } from "../components/demo-page";
import { types } from "../components/showcase";

export default function Page() {
  const { def, formData } = useAsFormDef(AltActionsForm);
  const [last, setLast] = useState<{ action?: string; submitted?: string }>({});
  return (
    <DemoPage
      title="Alt actions · text, push-down & align"
      width="max-w-xl"
      lead={
        <>
          One <code>@ui.form.action</code> sits in the footer of the password field. Three more
          carry <code>@ui.form.pushDown</code>, so they stand below the submit button. None of them
          submits the form.
        </>
      }
    >
      <AsForm
        def={def}
        formData={formData}
        types={types}
        hideRootTitle
        firstValidation="on-submit"
        data-testid="alt-actions-form"
        onSubmit={(data) => setLast({ submitted: JSON.stringify(data) })}
        onAction={(action) => setLast({ action })}
      />
      {last.action && (
        <div
          data-testid="alt-actions-last"
          className="scope-primary layer-0 border-1 rounded-r2 p-$m text-callout"
        >
          Action fired: <span className="font-700 text-current-hl">{last.action}</span>
        </div>
      )}
      {last.submitted && (
        <div
          data-testid="alt-actions-submit"
          className="scope-good layer-0 border-1 rounded-r2 p-$m text-callout"
        >
          Submitted: <span className="font-mono text-current-hl">{last.submitted}</span>
        </div>
      )}
    </DemoPage>
  );
}
