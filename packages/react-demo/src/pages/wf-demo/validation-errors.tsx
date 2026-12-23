import { DemoWfForm, WfDemoPage } from "../../components/demo-wf-form";

export default function Page() {
  return (
    <WfDemoPage
      title="Server-side validation errors"
      lead={
        <>
          The server refuses an address at <code>@example.com</code> or <code>@test.com</code> and
          sends the form back with an error. What was entered stays.
        </>
      }
    >
      <DemoWfForm name="api/wf-demo/validation-errors" submit="Submit" busy="Running…" />
    </WfDemoPage>
  );
}
