import { useState } from "react";
import { DemoWfForm, WfDemoPage } from "../../components/demo-wf-form";

export default function Page() {
  const [sent, setSent] = useState(false);
  return (
    <WfDemoPage
      title="Outlet pause · check your email"
      lead="The server sends a link and waits for it. For this page the run is over: it goes on where the link is opened. The server of the demo writes it to its console."
    >
      <DemoWfForm
        name="api/wf-demo/outlet-pause"
        submit="Send link"
        busy="Sending…"
        fixed
        onFinished={() => setSent(true)}
        renderWfFinished={() => (
          <div
            className="p-$m layer-0 border-1 rounded-r2"
            data-testid="outlet-pause-sent"
            data-sent={sent}
          >
            <h2 className="text-body-l font-700 m-0 mb-$xs">Check your email</h2>
            <p className="text-body text-current/70 m-0">
              We sent a magic link to <code>demo@example.com</code>. Click it to continue.
            </p>
          </div>
        )}
      />
    </WfDemoPage>
  );
}
