import type { AsComponentProps } from "@atscript/react-form";
import { useAsUnitTexts, useTracked, useUnit } from "@atscript/react-form/reactivity";
import { createPasskey, type AsPasskeyRequest } from "@atscript/ui-core/aooth";

export interface AsPasskeyProps extends AsComponentProps<string> {
  /** What the server asks a passkey for. None: the field shows nothing. */
  request?: AsPasskeyRequest | undefined;
  /**
   * The browser also offers the passkeys in the autofill of the input with
   * `@ui.form.autocomplete 'username webauthn'`. For a form to sign in, which then shows nothing
   * here when the browser has no passkeys.
   */
  autofill?: boolean | undefined;
}

export interface UseAsPasskeyReturn {
  /** The server asks for a passkey, and the browser can: show the button. */
  available: boolean;
  /** The browser asks the user, after a press: `start` does nothing. */
  busy: boolean;
  /** The field is disabled, read-only or hidden: `start` does nothing. */
  locked: boolean;
  /**
   * Why there is no passkey, or, without a button, that the browser has none. Not an error of the
   * form or of the field (`props.error`): show both. A cancel is no error.
   */
  error: string | undefined;
  /**
   * Asks the browser for a passkey, writes the answer into the field (as JSON) and runs the
   * field's action (`@ui.form.action`). Call it in the click itself: Safari wants that. It never
   * rejects.
   */
  start: () => Promise<void>;
}

/**
 * Signs in with a passkey, or adds one, in a component for a `string` field. `<AsPasskey>` is this
 * hook with our markup.
 */
export function useAsPasskey(props: AsPasskeyProps): UseAsPasskeyReturn {
  const { t } = useAsUnitTexts();
  const { request, autofill, value, onChange, onAction, formAction, error } = props;
  const locked = !!props.disabled || !!props.readonly || !!props.hidden;
  const live = { request, autofill, value, onChange, onAction, formAction, error, locked };
  const { shown, ask } = useUnit(
    (now: typeof live) =>
      createPasskey({
        request: () => now.request,
        autofill: () => now.autofill,
        locked: () => now.locked,
        value: () => now.value,
        setValue: (next) => now.onChange(next),
        act: () => {
          if (now.formAction) now.onAction(now.formAction.id);
        },
        fieldError: () => now.error,
        t,
      }),
    live,
    [t],
  );
  return { ...useTracked(shown), locked, start: ask };
}
