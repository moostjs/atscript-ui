import { useState, type ReactNode } from "react";
import {
  AsForm,
  useAsForm,
  useAsFormDef,
  useAsFormState,
  type AsFormHandle,
  type FormFieldChange,
} from "@atscript/react-form";
import { ChangeTrackingOrder } from "@atscript/vue-demo/src/client/pages/forms-demo/schemas/change-tracking.as";
import { DemoPage, FormData } from "../components/demo-page";
import { types } from "../components/showcase";

const ORDER = {
  reference: "ORD-2026-0042",
  status: "confirmed" as const,
  priority: false,
  notes: "Leave at the loading dock",
  gateCode: "4711",
  address: { street: "1 Market St", city: "San Francisco", postcode: "94105" },
  items: [
    { sku: "SKU-001", description: "Standard widget", qty: 3 },
    { sku: "SKU-002", description: "Deluxe widget", qty: 1 },
  ],
  // The database's: a patch has it as a condition (`$cas`), not as a value.
  version: 7,
};

const buttonClass = "h-fingertip-m px-$l rounded-base font-600 disabled:opacity-50";
const codeClass = "overflow-auto text-callout font-mono m-0 whitespace-pre-wrap";

export default function Page() {
  // An edit form: an emptied optional field holds its empty value, so the patch clears it.
  const { def, formData } = useAsFormDef(ChangeTrackingOrder, { value: ORDER, mode: "edit" });
  const [saved, setSaved] = useState<object>();
  const form = useAsForm({
    def,
    formData,
    trackChanges: true,
    firstValidation: "on-submit",
    onSubmit: save,
  });
  function save() {
    const patch = form.getPatch();
    if (Object.keys(patch).length === 0) return;
    // An app sends it here, with `const sent = form.getState().data` from before the request, and
    // after it calls `form.rebase(sent)` and `form.rebaseOnto({ value: fresh })` with the row read
    // again: what was typed meanwhile stays an edit, and the next save has the new version.
    setSaved(patch);
    form.rebase();
  }
  return (
    <DemoPage
      title="Change tracking · live patch"
      width="max-w-5xl"
      lead={
        <>
          A loaded order edited with <code>trackChanges</code>. Edit a field, the address or a line
          item, and see the patch for the database on the right. <strong>Discard changes</strong>{" "}
          goes back to the loaded order, <strong>Reset to empty</strong> to a new one.
        </>
      }
    >
      <div className="grid grid-cols-1 md:grid-cols-2 gap-$l items-start">
        <AsForm
          form={form}
          types={types}
          hideRootTitle
          hideSubmit
          data-testid="change-tracking-form"
          renderFooter={({ isDirty, changes, reset, revert }) => (
            <div className="flex items-center gap-$m mt-$m">
              <button
                type="button"
                data-testid="save-btn"
                className={`c8-filled scope-primary ${buttonClass}`}
                disabled={!isDirty}
                onClick={save}
              >
                Save changes
              </button>
              <button
                type="button"
                data-testid="discard-btn"
                className={`c8-flat border-1 ${buttonClass}`}
                disabled={!isDirty}
                onClick={() => void revert()}
              >
                Discard changes
              </button>
              <button
                type="button"
                data-testid="reset-btn"
                className={`c8-flat border-1 ${buttonClass}`}
                onClick={() => void reset()}
              >
                Reset to empty
              </button>
              <span
                data-testid="dirty-state"
                className={`text-callout font-600 ${isDirty ? "scope-warn text-current-hl" : "text-current-muted"}`}
              >
                {isDirty ? `${changes.length} unsaved change(s)` : "No unsaved changes"}
              </span>
            </div>
          )}
        />
        <div className="flex flex-col gap-$l sticky top-$l">
          <Panel title="Live patch · getPatch()">
            <LivePatch form={form} />
          </Panel>
          <Panel title="Changed fields · changes">
            <Changes form={form} />
          </Panel>
          {saved && (
            <Panel title="Last saved patch (echoed)">
              <pre data-testid="last-saved" className={codeClass}>
                {JSON.stringify(saved, null, 2)}
              </pre>
            </Panel>
          )}
          <Panel title="Form data">
            <pre data-testid="form-data" className={codeClass}>
              <FormData form={form} value />
            </pre>
          </Panel>
        </div>
      </div>
    </DemoPage>
  );
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="layer-0 border-1 rounded-r2 p-$m flex flex-col gap-$s">
      <h3 className="text-body-l font-600 m-0">{title}</h3>
      {children}
    </section>
  );
}

type Order = AsFormHandle<any, any>;

function LivePatch({ form }: { form: Order }) {
  const changes = useAsFormState((state) => state.changes, form);
  return (
    <pre data-testid="live-patch" className={codeClass}>
      {JSON.stringify(changes.length > 0 ? form.getPatch() : {}, null, 2)}
    </pre>
  );
}

function Changes({ form }: { form: Order }) {
  const changes = useAsFormState((state) => state.changes, form);
  if (!changes.length) {
    return (
      <p className="text-callout text-current-muted m-0">
        Nothing changed yet — edit a field on the left.
      </p>
    );
  }
  return (
    <ul className="flex flex-col gap-$xs p-0 list-none m-0">
      {changes.map((change) => (
        <li
          key={change.path}
          data-testid="change-row"
          className="flex flex-col gap-$xxs layer-1 border-1 rounded-base px-$s py-$xs"
        >
          <span className="font-mono text-callout font-600">{labelOf(change)}</span>
          <span className="font-mono text-[11px] text-current-muted overflow-auto">
            {JSON.stringify(change.before)} → {JSON.stringify(change.after)}
          </span>
        </li>
      ))}
    </ul>
  );
}

const labelOf = ({ kind, path }: FormFieldChange) =>
  kind === "array" ? `array · ${path}` : `set · ${path}`;
