import { optKey, optLabel } from "@atscript/ui";
import {
  AsFormRoot,
  useAsField,
  useAsForm,
  useAsTextInput,
  type FormFieldDef,
} from "@atscript/react-form";
import {
  AsWfRoot,
  useWfFinish,
  useWfFocus,
  useWfForm,
  useWfFormContext,
  useWfFormState,
} from "@atscript/react-wf";
import { useNavigate } from "react-router";
import type { PageProps } from "../../app";

// Not one component with markup and not one class of ours: hooks, and the markup of this page.

/** `?run=finish-manual` runs another workflow of the demo. */
export default function Page({ search }: PageProps) {
  const run = new URLSearchParams(search).get("run") ?? "multi-step";
  return <Workflow key={run} name={`api/wf-demo/${run}`} />;
}

function Workflow({ name }: { name: string }) {
  const wf = useWfForm({ path: "/api/wf", name });
  const { step } = useWfFormState((state) => state.formContext, wf);
  return (
    <main style={{ maxWidth: "40em", margin: "2em auto", padding: "0 1em" }}>
      <h1>A workflow, with our own components</h1>
      {typeof step === "number" && <p data-testid="own-step">Step {step}</p>}
      <AsWfRoot wf={wf}>
        <Screen />
      </AsWfRoot>
      <p>
        <button type="button" onClick={wf.restart}>
          From the start
        </button>
      </p>
    </main>
  );
}

function Screen() {
  const { retry } = useWfFormContext();
  const { formDef, formKey, loading, finished, error, expired } = useWfFormState();
  const screen = useWfFocus();
  if (finished) return <Finish />;
  if (!formDef && !error) return <p>One moment…</p>;
  return (
    <div ref={screen} aria-busy={loading}>
      {error && <p role="alert">{error.message}</p>}
      {formDef ? (
        <Step key={formKey} />
      ) : (
        <button type="button" onClick={() => void retry()}>
          {expired ? "Begin again" : "Once more"}
        </button>
      )}
    </div>
  );
}

function Step() {
  const wf = useWfFormContext();
  const { formDef, formData, formContext, errors, loading } = useWfFormState();
  const def = formDef!;
  const form = useAsForm({
    def,
    formData: formData!,
    formContext,
    errors,
    loading,
    firstValidation: "on-submit",
    onSubmit: (data) => void wf.submit(data),
  });
  return (
    <AsFormRoot form={form}>
      <form {...form.formProps} data-testid="own-form">
        {def.fields.map((field) => {
          const Field = kinds[field.type];
          return Field && <Field key={field.path} field={field} />;
        })}
        <button type="submit" disabled={loading}>
          Next
        </button>
      </form>
    </AsFormRoot>
  );
}

function Finish() {
  const finishedPayload = useWfFormState((state) => state.finishedPayload);
  const navigate = useNavigate();
  const { message, primary, options, trigger, actionsRef } = useWfFinish({
    payload: finishedPayload,
    navigate: (url) => navigate(url),
  });
  return (
    <section>
      <p role="status">{message?.text ?? "Done"}</p>
      {finishedPayload?.data !== undefined && (
        <pre data-testid="own-result">{JSON.stringify(finishedPayload.data)}</pre>
      )}
      <div ref={actionsRef}>
        {[...(primary ? [primary] : []), ...options].map((button) => (
          <button key={button.label} type="button" onClick={() => trigger(button)}>
            {button.label}
          </button>
        ))}
      </div>
    </section>
  );
}

function TextField({ field }: { field: FormFieldDef }) {
  const { value, onChange, type, autocomplete, onBlur, label, error, inputId, errorId } =
    useAsField<string>(field);
  return (
    <p>
      <label htmlFor={inputId}>{label}</label>{" "}
      <input
        {...useAsTextInput(value, onChange, { type, autocomplete }).inputProps}
        type={type}
        autoComplete={autocomplete}
        id={inputId}
        onBlur={onBlur}
        aria-invalid={!!error}
        aria-describedby={error ? errorId : undefined}
      />
      {error && (
        <em id={errorId} role="alert">
          {error}
        </em>
      )}
    </p>
  );
}

function ChoiceField({ field }: { field: FormFieldDef }) {
  const { value, onChange, onBlur, label, error, options = [] } = useAsField<string>(field);
  return (
    <fieldset onBlur={onBlur}>
      <legend>{label}</legend>
      {options.map((option) => (
        <label key={optKey(option)}>
          <input
            type="radio"
            name={field.path}
            checked={optKey(option) === value}
            onChange={() => onChange(optKey(option))}
          />{" "}
          {optLabel(option)}
        </label>
      ))}
      {error && <em role="alert">{error}</em>}
    </fieldset>
  );
}

function CheckField({ field }: { field: FormFieldDef }) {
  const { value, onChange, onBlur, label, error } = useAsField<boolean>(field);
  return (
    <p>
      <label>
        <input
          type="checkbox"
          checked={value ?? false}
          onChange={(event) => onChange(event.target.checked)}
          onBlur={onBlur}
        />{" "}
        {label}
      </label>
      {error && <em role="alert">{error}</em>}
    </p>
  );
}

const kinds: Record<string, typeof TextField | undefined> = {
  text: TextField,
  radio: ChoiceField,
  checkbox: CheckField,
};
