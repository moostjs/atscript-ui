import type { OrUndefined } from "@atscript/react-form";
import { createContext, use, useState, type ReactNode } from "react";
import { useLive, useTracked } from "@atscript/react-form/reactivity";
import { cellLocaleOf, type CellLocale, type CellLocaleRefs } from "@atscript/ui-core/locale";

export type { CellLocale } from "@atscript/ui-core/locale";

const CellLocaleContext = createContext<CellLocaleRefs | null>(null);
const BROWSER = cellLocaleOf(undefined);

export interface AsCellLocaleProviderProps extends OrUndefined<CellLocale> {
  children?: ReactNode;
}

/**
 * The language and the time zone the cells below show numbers and dates in, such as the user's
 * preferences. Without it, those of the browser.
 */
export function AsCellLocaleProvider({ language, timezone, children }: AsCellLocaleProviderProps) {
  const live = useLive({ language, timezone });
  const [refs] = useState(() =>
    cellLocaleOf(() => ({ language: live.language, timezone: live.timezone })),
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

/** The cell locale around the caller, for a unit of the core. */
export const useCellLocaleRefs = (): CellLocaleRefs => use(CellLocaleContext) ?? BROWSER;

export interface UseCellLocaleReturn {
  /** A language tag for `Intl`: the browser's by default. */
  locale: string;
  /** An IANA time zone; `undefined` for the browser's. */
  timezone: string | undefined;
}

/** The language and the time zone to format a cell in. */
export function useCellLocale(): UseCellLocaleReturn {
  const { locale, timezone } = useCellLocaleRefs();
  return { locale: useTracked(locale), timezone: useTracked(timezone) };
}
