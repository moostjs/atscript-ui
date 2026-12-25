export { default as AsConsentArray } from "./components/as-consent-array.vue";
export { default as AsCopy } from "./components/as-copy.vue";
export { default as AsPasskey } from "./components/as-passkey.vue";
export { default as AsPasswordRules } from "./components/as-password-rules.vue";
export { default as AsQrCode } from "./components/as-qr-code.vue";
export { default as AsSsoProviders } from "./components/as-sso-providers.vue";

export type {
  AsConsentArrayItem,
  AsPasskeyRequest,
  AsPasswordRulesPolicy,
  AsSsoProvider,
} from "./types";

// The state behind AsPasskey, for a button of your own
export {
  useAsPasskey,
  type UseAsPasskeyProps,
  type UseAsPasskeyReturn,
} from "./composables/use-as-passkey";

// The rules behind AsPasswordRules / AsConsentArray, for a component of your own
export { consentRule, evaluatePasswordPolicies } from "./rules";
export type { AsPasswordPolicyResult } from "./rules";
