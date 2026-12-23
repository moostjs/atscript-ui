import { DemoWfForm, WfDemoPage } from "../../components/demo-wf-form";

export default function Page() {
  return (
    <WfDemoPage
      title="Finish · message only"
      lead="The run ends with a banner: no countdown and no buttons."
    >
      <DemoWfForm name="api/wf-demo/finish-message" submit="Run" busy="Running…" />
    </WfDemoPage>
  );
}
