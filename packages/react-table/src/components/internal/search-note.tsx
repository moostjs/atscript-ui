import { useAsLocale } from "@atscript/react-form/locale";
import type { SearchNote as Note } from "@atscript/ui-core/table";

interface SearchNoteProps {
  note: Note;
  onClear: () => void;
}

/** In place of totals while the rows are searched: the sentence and its button, or a dash. */
export function SearchNote({ note, onClear }: SearchNoteProps) {
  const { t } = useAsLocale();
  const text = t("UI_GROUP_NO_SEARCH");
  return note === "says" ? (
    <>
      <span className="as-analytical-table-note-text">{text}</span>
      <button type="button" className="as-analytical-table-note-btn" onClick={onClear}>
        {t("UI_GROUP_CLEAR_SEARCH")}
      </button>
    </>
  ) : (
    <span className="as-no-totals" title={text}>
      <span aria-hidden="true">–</span>
      <span className="as-sr-only">{text}</span>
    </span>
  );
}
