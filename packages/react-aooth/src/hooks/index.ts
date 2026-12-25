// The public hooks: `index.ts` exports this file, and our components import from nowhere else.
export {
  useAsConsentArray,
  type AsConsentArrayProps,
  type AsConsentArrayRow,
  type UseAsConsentArrayReturn,
} from "./use-as-consent-array";
export { useAsCopy, type UseAsCopyReturn } from "./use-as-copy";
export { useAsPasskey, type AsPasskeyProps, type UseAsPasskeyReturn } from "./use-as-passkey";
export { useAsQrCode, type UseAsQrCodeOptions, type UseAsQrCodeReturn } from "./use-as-qr-code";
export {
  useAsSsoProviders,
  type AsSsoProvidersProps,
  type UseAsSsoProvidersReturn,
} from "./use-as-sso-providers";
