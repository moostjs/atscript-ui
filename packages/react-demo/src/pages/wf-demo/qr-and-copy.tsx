import { AsCopy, AsQrCode } from "@atscript/react-aooth";
import { DemoWfForm, WfDemoPage } from "../../components/demo-wf-form";

const components = { "qr-code": AsQrCode, copy: AsCopy };

export default function Page() {
  return (
    <WfDemoPage
      title="QR code + copy field"
      lead={
        <>
          Values that come from the server, shown with <code>AsQrCode</code> and <code>AsCopy</code>{" "}
          of <code>@atscript/react-aooth</code>.
        </>
      }
    >
      <DemoWfForm
        name="api/wf-demo/qr-and-copy"
        components={components}
        submit="Continue"
        busy="Running…"
      />
    </WfDemoPage>
  );
}
