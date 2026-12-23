import { useState } from "react";
import { DemoWfForm, WfDemoPage } from "../../components/demo-wf-form";

export default function Page() {
  const [step, setStep] = useState(0);
  return (
    <WfDemoPage
      title="Multi-step · 3 rounds"
      lead="Three forms, one after the other. The server says which step it is."
    >
      {step > 0 && (
        <div className="text-caption text-current/60" data-testid="multi-step-indicator">
          Step {step} of 3
        </div>
      )}
      <DemoWfForm
        name="api/wf-demo/multi-step"
        submit="Continue"
        busy="Running…"
        onForm={(_def, context) => {
          if (typeof context.step === "number") setStep(context.step);
        }}
      />
    </WfDemoPage>
  );
}
