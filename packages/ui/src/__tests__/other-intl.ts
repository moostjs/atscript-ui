import { vi } from "vitest";

/**
 * `Intl` as another browser has it: `digits` decimals for every currency. Chrome and Safari do not
 * agree on forints. Ends with `vi.restoreAllMocks()`; what is kept per locale stays, so ask for a
 * locale that no other test uses.
 */
export function mockIntlDigits(digits: number) {
  const { prototype } = Intl.NumberFormat;
  const options = Reflect.get(prototype, "resolvedOptions") as (
    this: Intl.NumberFormat,
  ) => Intl.ResolvedNumberFormatOptions;
  vi.spyOn(prototype, "resolvedOptions").mockImplementation(function (this: Intl.NumberFormat) {
    return { ...options.call(this), maximumFractionDigits: digits };
  });
}
