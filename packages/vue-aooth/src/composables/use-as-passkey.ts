import { createPasskey } from "@atscript/ui-core/aooth";
import type { TAsComponentProps } from "@atscript/vue-form";
import { useAsTexts } from "@atscript/vue-form/locale";
import {
  computed,
  onActivated,
  onBeforeUnmount,
  onDeactivated,
  onMounted,
  type ComputedRef,
} from "vue";
import type { AsPasskeyRequest } from "../types";

/** The props of a component for a passkey field: those every field gets, and its own. */
export interface UseAsPasskeyProps extends Pick<
  TAsComponentProps<string | undefined>,
  "model" | "disabled" | "readonly" | "hidden" | "formAction" | "error"
> {
  /** What the server asks a passkey for. None: there is nothing to press. */
  request?: AsPasskeyRequest;
  /**
   * The browser also offers the passkeys in the autofill of the input with
   * `@ui.form.autocomplete 'username webauthn'`. For a form to sign in.
   */
  autofill?: boolean;
}

export interface UseAsPasskeyReturn {
  /** The server asks for a passkey, and the browser can: show the button. */
  available: ComputedRef<boolean>;
  /** The browser asks the user, after a press: `start` does nothing. */
  busy: ComputedRef<boolean>;
  /** The field is disabled, read-only or hidden: `start` does nothing. */
  locked: ComputedRef<boolean>;
  /**
   * Why there is no passkey, or, without a button, that the browser has none. Not an error of the
   * form or of the field (`props.error`): show both. A cancel is no error.
   */
  error: ComputedRef<string | undefined>;
  /**
   * Asks the browser for a passkey, writes the answer into the field (as JSON) and runs the
   * field's action (`@ui.form.action`). Call it in the click itself: Safari wants that. It never
   * rejects.
   */
  start: () => Promise<void>;
}

/**
 * Signs in with a passkey, or adds one, in a component for a `string` field. `<AsPasskey>` is this
 * composable with our markup:
 *
 * ```ts
 * const props = defineProps<TAsComponentProps<string | undefined> & UseAsPasskeyProps>();
 * const emit = defineEmits<{ (e: "action", name: string): void }>();
 * const { available, busy, error, start } = useAsPasskey(props, (name) => emit("action", name));
 * ```
 */
export function useAsPasskey(
  props: UseAsPasskeyProps,
  onAction: (name: string) => void,
): UseAsPasskeyReturn {
  const { t } = useAsTexts();
  const locked = computed(() => !!props.disabled || !!props.readonly || !!props.hidden);
  const passkey = createPasskey({
    request: () => props.request,
    autofill: () => props.autofill,
    locked: () => locked.value,
    value: () => props.model.value,
    setValue: (value) => {
      props.model.value = value;
    },
    act: () => {
      if (props.formAction) onAction(props.formAction.id);
    },
    fieldError: () => props.error,
    t,
  });

  // On the page alone: a server has no browser to ask, and a `<KeepAlive>` keeps what is not shown.
  let stop: (() => void) | undefined;
  const run = () => void (stop ??= passkey.start());
  const halt = () => {
    stop?.();
    stop = undefined;
  };
  onMounted(run);
  onActivated(run);
  onDeactivated(halt);
  onBeforeUnmount(halt);

  const { shown, ask } = passkey;
  return {
    available: computed(() => shown.value.available),
    busy: computed(() => shown.value.busy),
    locked,
    error: computed(() => shown.value.error),
    start: ask,
  };
}
