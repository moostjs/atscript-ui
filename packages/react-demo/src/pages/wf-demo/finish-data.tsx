import { DemoWfForm, WfDemoPage } from "../../components/demo-wf-form";

interface Greeting {
  greeting: string;
  timestamp: number;
}

export default function Page() {
  return (
    <WfDemoPage
      title="Finish · data payload"
      lead={
        <>
          The run ends with data, which this page shows itself with <code>renderWfFinished</code>.
        </>
      }
    >
      <DemoWfForm
        name="api/wf-demo/finish-data"
        submit="Run"
        busy="Running…"
        renderWfFinished={({ payload }) => {
          const data = payload?.data as Greeting | undefined;
          return (
            <div className="flex flex-col gap-$s">
              {payload?.message && (
                <div
                  className="p-$m layer-0 border-1 rounded-r2"
                  data-level={payload.message.level}
                >
                  {payload.message.text}
                </div>
              )}
              {data && (
                <div
                  className="p-$m layer-0 border-1 rounded-r2 flex flex-col gap-$xs"
                  data-testid="finish-data-payload"
                >
                  <div className="text-callout text-current/60">Greeting</div>
                  <div className="text-body-l">{data.greeting}</div>
                  <div className="text-caption text-current/50 font-mono">ts: {data.timestamp}</div>
                </div>
              )}
            </div>
          );
        }}
      />
    </WfDemoPage>
  );
}
