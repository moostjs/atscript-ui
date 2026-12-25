import { defineShortcuts } from "vunor/theme";

export const asPasskeyShortcuts = defineShortcuts({
  // The shell's `field-class`; `scope-neutral` for the calm card-chrome of the
  // button, as in `as-sso-providers`, next to which it stands in a sign-in form.
  "as-passkey": "scope-neutral w-full",
  // The one child of the shell's flex-ROW input row: button, then message.
  "as-passkey-stack": "flex flex-col gap-$xs w-full",
  // While busy it is `aria-disabled`, which `disabled-soft` paints as `:disabled`.
  "as-passkey-btn":
    "c8-chrome btn w-full h-fingertip-l justify-center gap-$s px-$m text-body-l cursor-pointer disabled-soft",
  "as-passkey-icon": "text-[1.25em] flex-shrink-0",
  // Why it did not work, below the button.
  "as-passkey-error": "scope-error text-current-hl text-callout",
  // In place of the button: the browser has no passkeys.
  "as-passkey-note": "text-callout text-current-muted",
});
