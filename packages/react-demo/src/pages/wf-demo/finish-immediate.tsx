import { useNavigate } from "react-router";
import { DemoWfForm, WfDemoPage } from "../../components/demo-wf-form";

export default function Page() {
  const navigate = useNavigate();
  return (
    <WfDemoPage
      title="Finish · trigger: immediate"
      lead={
        <>
          The end of the run redirects at once. With <code>navigate</code> the router of the app
          goes there, without a page load.
        </>
      }
    >
      <DemoWfForm
        name="api/wf-demo/finish-immediate"
        submit="Run"
        busy="Running…"
        navigate={(url) => navigate(url)}
      />
    </WfDemoPage>
  );
}
