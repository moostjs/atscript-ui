import { consentRule as rule, type AsConsentArrayItem } from "@atscript/ui-core/aooth";

type Consents = readonly AsConsentArrayItem[] | undefined;

/**
 * The validation rule of a group of consents, as `AsConsentArray` checks them: `true` when the
 * value holds the id of every required one, else the `required` message of the first that is
 * missing. For the `rules` of `useAsCustomField`; keep it while the consents are the same
 * (`useMemo`), or give a function that returns those of the moment.
 */
export const consentRule: (
  consents: Consents | (() => Consents),
) => (value: readonly string[] | undefined) => true | string = rule;
