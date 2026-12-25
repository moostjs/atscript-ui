import type { ReactNode } from "react";
import { fieldOf } from "@atscript/ui";
import { AsFormRoot, createAsFormDef, useAsField, useAsForm } from "@atscript/react-form";
import * as aooth from "../index";
import { sweep, type Counter } from "../../../react-form/src/__tests__/render-counts";
import { ConsentsForm, PasskeyForm, SignInForm } from "./fixtures/aooth-forms.as";

/** The hook is called inside a form, by a component that renders with the page. */
const inside =
  (type: typeof ConsentsForm | typeof SignInForm | typeof PasskeyForm, use: () => unknown) =>
  (counter: Counter) => {
    const { def, formData } = createAsFormDef(type as typeof ConsentsForm);
    function Inside() {
      counter.one();
      use();
      return null;
    }
    return function Page(): ReactNode {
      return (
        <AsFormRoot form={useAsForm({ def, formData, onSubmit: () => {} })} types={{}}>
          <Inside />
        </AsFormRoot>
      );
    };
  };

const CONSENTS = fieldOf(createAsFormDef(ConsentsForm).def, "consents");
const PASSKEY = fieldOf(createAsFormDef(PasskeyForm).def, "passkey");
const PROVIDER = fieldOf(createAsFormDef(SignInForm).def, "provider");

sweep(
  aooth,
  {
    useAsConsentArray: inside(ConsentsForm, () => {
      const props = useAsField<string[]>(CONSENTS, { followValue: true });
      return aooth.useAsConsentArray({
        ...props,
        value: [...(props.value ?? [])],
        onChange: () => {},
        onBlur: () => {},
        pendingConsents: [{ id: "a", text: "I agree", required: "Needed" } as never],
      });
    }),
    useAsSsoProviders: inside(SignInForm, () => {
      const props = useAsField<string>(PROVIDER);
      return aooth.useAsSsoProviders({
        ...props,
        providers: [{ id: "a", label: "A" } as never],
      });
    }),
    useAsPasskey: inside(PasskeyForm, () => {
      const props = useAsField<string>(PASSKEY);
      return aooth.useAsPasskey({
        ...props,
        onChange: () => {},
        request: { kind: "login", options: { challenge: "AAAA" } },
        autofill: true,
      });
    }),
    useAsCopy: inside(ConsentsForm, () => aooth.useAsCopy("a")),
    useAsQrCode: inside(ConsentsForm, () =>
      aooth.useAsQrCode({ uri: "otpauth://a?secret=B", size: 9 }),
    ),
  },
  { mount: 5, again: 3 },
);
