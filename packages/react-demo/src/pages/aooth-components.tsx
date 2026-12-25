import { useState, type ReactNode } from "react";
import type { TAtscriptAnnotatedType } from "@atscript/typescript/utils";
import {
  AsForm,
  useAsForm,
  useAsFormDef,
  type AsFieldComponents,
  type UseAsFormOptions,
} from "@atscript/react-form";
import {
  AsConsentArray,
  AsCopy,
  AsPasskey,
  AsPasswordRules,
  AsSsoProviders,
} from "@atscript/react-aooth";
import {
  AddPasskeyForm,
  ConsentReviewForm,
  PasskeyLoginForm,
  RecoveryCodesForm,
  SetPasswordForm,
  SsoLoginForm,
} from "@atscript/vue-demo/src/client/pages/forms-demo/schemas/aooth-components.as";
import type { PageProps } from "../app";
import { DemoPage, FormPreview } from "../components/demo-page";
import { types } from "../components/showcase";

const components: AsFieldComponents = {
  AsConsentArray,
  AsCopy,
  AsPasskey,
  AsPasswordRules,
  AsSsoProviders,
};

export default function Page({ search }: PageProps) {
  return (
    <DemoPage
      title="Aooth components"
      gap="gap-$xl"
      lead={
        <>
          Components of <code>@atscript/react-aooth</code>, named by <code>@ui.form.component</code>{" "}
          and fed with <code>@ui.form.fn.attr</code>.
        </>
      }
    >
      <Consents withError={new URLSearchParams(search).get("inject-consent-error") === "1"} />
      <Section
        id="b"
        title="Section B — Set password with live rules"
        type={SetPasswordForm}
        lead={
          <>
            <code>AsPasswordRules</code> checks the policies against the password at every key.
          </>
        }
      />
      <Providers />
      <Passkeys />
      <RecoveryCodes />
    </DemoPage>
  );
}

/** With an error of the server, which `?inject-consent-error=1` starts with and the button changes. */
function Consents({ withError }: { withError: boolean }) {
  const [errors, setErrors] = useState<Record<string, string>>(
    withError ? { consents: "Backend: pending consents must be accepted" } : {},
  );
  const [changes, setChanges] = useState<unknown[]>([]);
  return (
    <Section
      id="a"
      title="Section A — Consent review"
      type={ConsentReviewForm}
      lead={
        <>
          <code>AsConsentArray</code> edits a <code>string[]</code>: the ids of the ticked consents.
        </>
      }
      form={{
        errors,
        onChange: (type, path, value) => setChanges((all) => [...all, [type, path, value]]),
      }}
    >
      <button
        type="button"
        className="sr-only"
        data-testid="aooth-section-a-push-alt-error"
        onClick={() => setErrors({ consents: "Backend: server-side validation failed" })}
      >
        push alt error
      </button>
      <output className="sr-only" data-testid="aooth-section-a-changes">
        {JSON.stringify(changes)}
      </output>
    </Section>
  );
}

function Providers() {
  const [action, setAction] = useState<{ name: string; provider?: string }>();
  return (
    <Section
      id="c"
      title="Section C — SSO provider picker"
      type={SsoLoginForm}
      lead={
        <>
          One press on a button of <code>AsSsoProviders</code> selects the provider and runs the
          form's action.
        </>
      }
      hideSubmit
      form={{
        onAction: (name, data) =>
          setAction({ name, provider: (data as { ssoProvider?: string }).ssoProvider }),
      }}
    >
      <div
        className="layer-0 border-1 rounded-r2 p-$m text-callout"
        data-testid="aooth-components-section-c-action"
      >
        <span className="font-600 text-current-muted">Last fired action:</span>{" "}
        {action ? (
          <>
            <code>{action.name}</code> → provider <code>{action.provider}</code>
          </>
        ) : (
          "none yet — click a provider above"
        )}
      </div>
    </Section>
  );
}

function Passkeys() {
  const [actions, setActions] = useState<unknown[]>([]);
  const onAction = (name: string, data: unknown) => {
    const { passkey } = data as { passkey: string };
    const answer = JSON.parse(passkey).response.clientDataJSON ? "answer" : "none";
    setActions((all) => [...all, [name, answer]]);
  };
  const forms = [useAsFormDef(AddPasskeyForm), useAsFormDef(PasskeyLoginForm)];
  return (
    <section className="flex flex-col gap-$m">
      <div className="flex flex-col gap-$xxs">
        <h2 className="text-h5 m-0">Section D — Passkeys</h2>
        <p className="text-callout text-current-muted m-0">
          <code>AsPasskey</code> asks the browser with the options of the server, writes the answer
          into the field and runs the field's action. The first form adds a passkey, the second one
          signs in, also from the autofill of the username.
        </p>
      </div>
      {forms.map((form, i) => (
        <AsForm
          key={i}
          {...form}
          types={types}
          components={components}
          data-testid={`aooth-components-section-d-form-${i}`}
          onAction={onAction}
          onSubmit={() => setActions((all) => [...all, "submit"])}
        />
      ))}
      <output
        className="layer-0 border-1 rounded-r2 p-$m text-callout"
        data-testid="aooth-components-section-d-actions"
      >
        {JSON.stringify(actions)}
      </output>
    </section>
  );
}

/** The user confirms with the submit button that the codes are saved. */
function RecoveryCodes() {
  const [saved, setSaved] = useState(false);
  return (
    <section className="flex flex-col gap-$m">
      <div className="flex flex-col gap-$xxs">
        <h2 className="text-h5 m-0">Section E — Recovery codes</h2>
        <p className="text-callout text-current-muted m-0">
          <code>AsCopy</code> with <code>multiline</code> shows a text line by line, in two columns
          where there is room, and copies it with its line breaks. On paper it is black on white,
          without the button.
        </p>
      </div>
      <AsForm
        {...useAsFormDef(RecoveryCodesForm)}
        types={types}
        components={components}
        data-testid="aooth-components-section-e-form"
        onSubmit={() => setSaved(true)}
      />
      <output
        className="layer-0 border-1 rounded-r2 p-$m text-callout"
        data-testid="aooth-components-section-e-saved"
      >
        {saved ? "saved" : "not saved yet"}
      </output>
    </section>
  );
}

function Section(props: {
  id: "a" | "b" | "c";
  title: string;
  lead: ReactNode;
  type: TAtscriptAnnotatedType;
  form?: Partial<UseAsFormOptions>;
  hideSubmit?: boolean;
  children?: ReactNode;
}) {
  const { id, title } = props;
  const { def, formData } = useAsFormDef(props.type);
  const form = useAsForm({
    def,
    formData,
    firstValidation: "on-submit",
    onSubmit: (data) => console.log(`${title} submitted:`, data),
    ...props.form,
  });
  return (
    <section className="flex flex-col gap-$m">
      <div className="flex flex-col gap-$xxs">
        <h2 className="text-h5 m-0">{title}</h2>
        <p className="text-callout text-current-muted m-0">{props.lead}</p>
      </div>
      <AsForm
        form={form}
        types={types}
        components={components}
        hideRootTitle
        hideSubmit={props.hideSubmit}
        data-testid={`aooth-components-section-${id}-form`}
      />
      {props.children}
      <FormPreview
        form={form}
        className=""
        title={`Section ${id.toUpperCase()} · model preview`}
        testId={`aooth-components-section-${id}-preview`}
      />
    </section>
  );
}
