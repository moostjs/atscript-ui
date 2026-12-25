export {
  consentRow,
  parseConsentText,
  toggleConsent,
  type ConsentRow,
  type ConsentRowOptions,
  type ConsentSegment,
} from "./aooth/consent";
export { createCopyText, type CopyText } from "./aooth/copy";
export {
  createPasskey,
  type Passkey,
  type PasskeyOptions,
  type PasskeyShown,
} from "./aooth/passkey";
export { createQrCode, type QrCode, type QrCodeOptions, type QrRenderer } from "./aooth/qr-code";
export { consentRule, evaluatePasswordPolicies, type AsPasswordPolicyResult } from "./aooth/rules";
export type {
  AsConsentArrayItem,
  AsPasskeyRequest,
  AsPasswordRulesPolicy,
  AsSsoProvider,
} from "./aooth/types";
export type { Unit } from "./reactivity";
