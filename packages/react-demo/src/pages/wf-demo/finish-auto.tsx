import { useNavigate } from "react-router";
import { DemoWfForm, WfDemoPage } from "../../components/demo-wf-form";

export default function Page() {
  const navigate = useNavigate();
  return (
    <WfDemoPage
      title="Finish · trigger: auto"
      lead="The finish screen counts down to its redirect. The button skips the wait and fills up with it."
    >
      <DemoWfForm
        name="api/wf-demo/finish-auto"
        submit="Run"
        busy="Running…"
        navigate={(url) => navigate(url)}
      />
    </WfDemoPage>
  );
}
