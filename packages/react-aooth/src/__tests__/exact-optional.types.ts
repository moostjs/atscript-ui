import type { AsComponentProps } from "@atscript/react-form";
import type { Refused } from "../../../react-form/src/__tests__/types-program";
import type {
  AsConsentArrayProps,
  AsCopyProps,
  AsPasskeyProps,
  AsPasswordRulesProps,
  AsQrCodeProps,
  AsSsoProvidersProps,
  UseAsQrCodeOptions,
} from "../index";

/** The props a component adds to those of every field. */
type Own<T> = Refused<Omit<T, keyof AsComponentProps>>;

export type ConsentArray = Own<AsConsentArrayProps>;
export type Copy = Own<AsCopyProps>;
export type Passkey = Own<AsPasskeyProps>;
export type PasswordRules = Own<AsPasswordRulesProps>;
export type QrCode = Own<AsQrCodeProps>;
export type SsoProviders = Own<AsSsoProvidersProps>;
export type QrCodeOptions = Refused<UseAsQrCodeOptions>;
/** That the check finds one. */
export type Control = Refused<{ a?: string; b?: string | undefined; c: string }>;
