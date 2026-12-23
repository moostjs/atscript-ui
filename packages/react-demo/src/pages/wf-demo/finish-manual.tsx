import { AsWfFinish } from "@atscript/react-wf";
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
          itself with <code>renderPrimary</code> of <code>&lt;AsWfFinish&gt;</code>.
        </>
      }
    >
      <DemoWfForm
        name="api/wf-demo/finish-manual"
        submit="Run"
        busy="Running…"
        renderWfFinished={({ payload }) => (
          <AsWfFinish
            payload={payload}
            navigate={(url) => navigate(url)}
            renderPrimary={({ button, trigger }) => (
              <button
                type="button"
                className="c8-filled scope-primary h-fingertip-m px-$m rounded-base font-600 shadow-popup"
                onClick={trigger}
              >
                ★ {button.label}
              </button>
            )}
          />
        )}
      />
    </WfDemoPage>
  );
}
