import { useNavigate } from "react-router";
import { DemoWfForm, WfDemoPage } from "../../components/demo-wf-form";

export default function Page() {
  const navigate = useNavigate();
  return (
    <WfDemoPage
      title="Finish · trigger: manual"
      lead={
        <>
          The user decides how it goes on. Enter presses the primary button, which this page renders
          itself with <code>renderFinishPrimary</code>.
        </>
      }
    >
      <DemoWfForm
        name="api/wf-demo/finish-manual"
        submit="Run"
        busy="Running…"
        navigate={(url) => navigate(url)}
        renderFinishPrimary={({ button, trigger }) => (
          <button
            type="button"
            className="c8-filled scope-primary h-fingertip-m px-$m rounded-base font-600 shadow-popup"
            onClick={trigger}
          >
            ★ {button.label}
          </button>
        )}
      />
    </WfDemoPage>
  );
}
