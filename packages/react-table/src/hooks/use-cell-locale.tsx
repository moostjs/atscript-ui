import { createContext, use, useMemo, useState, type ReactNode } from "react";
import { useHandedDown } from "@atscript/react-form/internal";
import { useTracked } from "@atscript/react-form/reactivity";
import { cellLocaleOf, type CellLocaleRefs } from "@atscript/ui-core/locale";

const CellLocaleContext = createContext<CellLocaleRefs | null>(null);
const BROWSER = cellLocaleOf(undefined);

export interface AsCellLocaleProviderProps {
  /** A language tag for `Intl`, such as `"en-GB"`. Default: the browser's. */
  locale?: string | undefined;
  /** An IANA time zone, such as `"Europe/Berlin"`. Default: the browser's. */
  timeZone?: string | undefined;
  children?: ReactNode;
}

/**
 * The language and the time zone the cells below show numbers and dates in, such as the user's
 * preferences. Without it, those of the browser.
 */
export function AsCellLocaleProvider({ locale, timeZone, children }: AsCellLocaleProviderProps) {
  const now = useHandedDown({ locale, timeZone });
  const refs = useMemo(
    () => cellLocaleOf(() => ({ language: now.locale, timezone: now.timeZone })),
    [now],
  );
  return <CellLocaleContext value={refs}>{children}</CellLocaleContext>;
}

/** The cell locale of a table, for the tables and the cells inside it. */
export function CellLocaleScope({
  locale,
  children,
}: {
  locale: CellLocaleRefs;
  children: ReactNode;
}) {
  return <CellLocaleContext value={locale}>{children}</CellLocaleContext>;
}

/** The cell locale around the caller, for a unit of the core: the same refs, which follow it. */
export function useCellLocaleRefs(): CellLocaleRefs {
  const [refs] = useState(use(CellLocaleContext) ?? BROWSER);
  return refs;
}

export interface UseCellLocaleReturn {
  /** A language tag for `Intl`: the browser's by default. */
  locale: string;
  /** An IANA time zone; `undefined` for the browser's. */
  timeZone: string | undefined;
}

/** The language and the time zone to format a cell in. */
export function useCellLocale(): UseCellLocaleReturn {
  const { locale, timezone } = use(CellLocaleContext) ?? BROWSER;
  return { locale: useTracked(locale), timeZone: useTracked(timezone) };
}
