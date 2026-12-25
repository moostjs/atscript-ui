import { AsPasskey } from "@atscript/react-aooth";
import { DemoWfForm, WfDemoPage } from "../../components/demo-wf-form";

const components = { AsPasskey };

export default function Page() {
  return (
    <WfDemoPage
      title="Passkey the server refuses"
      lead={
        <>
          The server refuses each passkey and sends a new challenge. After three passkeys from the
          autofill, <code>AsPasskey</code> leaves it to the button.
        </>
      }
    >
      <DemoWfForm
        name="api/wf-demo/passkey-refused"
        components={components}
        submit="Continue"
        busy="Running…"
      />
    </WfDemoPage>
  );
}
