import { DemoWfForm, WfDemoPage } from "../../components/demo-wf-form";

export default function Page() {
  return (
    <WfDemoPage
      title="Finish · aborted"
      lead={
        <>
          Two ends: Submit sends the form, and Cancel ends the run with <code>abortWf</code>.
        </>
      }
    >
      <DemoWfForm name="api/wf-demo/finish-aborted" submit="Submit" busy="Running…" />
    </WfDemoPage>
  );
}
