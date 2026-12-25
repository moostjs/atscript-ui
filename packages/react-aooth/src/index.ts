export { AsConsentArray } from "./components/as-consent-array";
export { AsCopy, type AsCopyProps } from "./components/as-copy";
export { AsPasskey } from "./components/as-passkey";
export { AsPasswordRules, type AsPasswordRulesProps } from "./components/as-password-rules";
export { AsQrCode, type AsQrCodeProps } from "./components/as-qr-code";
export { AsSsoProviders } from "./components/as-sso-providers";

export * from "./hooks";

// The rules behind AsPasswordRules and AsConsentArray, for a component of your own
export { consentRule } from "./consent-rule";
export {
  evaluatePasswordPolicies,
  type AsConsentArrayItem,
  type AsPasskeyRequest,
  type AsPasswordPolicyResult,
  type AsPasswordRulesPolicy,
  type AsSsoProvider,
  type ConsentSegment,
} from "@atscript/ui-core/aooth";
