import { useAsLocale } from "@atscript/react-form/locale";
import { statusWords, type UiStatusInfo } from "@atscript/ui-core/table";

/**
 * The icon of a status, whose shape and colour the element around it gives. A screen reader says
 * the text of the status, and without one its name where no word stands beside it (`isAlone`).
 */
export function StatusIcon({ info, isAlone }: { info: UiStatusInfo; isAlone?: boolean }) {
  const { t } = useAsLocale();
  if (!isAlone && !info.text) return <span className="as-status-icon" aria-hidden="true" />;
  return <span className="as-status-icon" role="img" aria-label={statusWords(info, t)} />;
}
