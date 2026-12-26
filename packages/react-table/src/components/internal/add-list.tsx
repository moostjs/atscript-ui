import { useEffect, useId, useRef } from "react";
import { useAsLocale } from "@atscript/react-form/locale";
import type { AsLevelList, AsTotalList } from "../../hooks";

export interface AddListProps {
  list: Pick<AsLevelList | AsTotalList, "addable" | "search" | "hasSearch" | "set">;
  label: string;
  /** Shows `label` above it. */
  titled?: boolean;
  onAdd: (field: string, button: HTMLElement) => void;
}

/** The fields that can be added to the levels or the totals. */
export function AddList({ list, label, titled, onAdd }: AddListProps) {
  const { t } = useAsLocale();
  const titleId = useId();
  const { addable, search, hasSearch } = list;
  const input = useSearchEscape(search, () => list.set({ search: "" }));
  return (
    <>
      {titled && (
        <p id={titleId} className="as-add-list-title">
          {label}
        </p>
      )}
      {hasSearch && (
        <div className="as-add-list-search">
          <span className="as-orderable-list-search-icon i-as-search" aria-hidden="true" />
          <input
            ref={input}
            type="text"
            className="as-orderable-list-search"
            placeholder={t("UI_SEARCH_PLACEHOLDER")}
            aria-label={t("UI_SEARCH_PLACEHOLDER")}
            value={search}
            onChange={(event) => list.set({ search: event.target.value })}
          />
        </div>
      )}
      {addable.length > 0 ? (
        // Safari takes the role from a list without bullets.
        // eslint-disable-next-line jsx-a11y/no-redundant-roles
        <ul
          className="as-add-list"
          role="list"
          aria-labelledby={titled ? titleId : undefined}
          aria-label={titled ? undefined : label}
        >
          {addable.map(({ field, label: name, again }) => (
            <li key={field} className="as-add-list-item" data-as-name-box="">
              <button
                type="button"
                className="as-add-list-btn"
                onClick={(event) => onAdd(field, event.currentTarget)}
              >
                <span className="as-add-list-icon i-as-plus" aria-hidden="true" />
                <span className="as-add-list-name" data-as-name={name}>
                  {name}
                  {again && (
                    <>
                      {" "}
                      <span className="as-add-list-hint">{t("UI_GROUP_AGAIN")}</span>
                    </>
                  )}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="as-add-list-none">{t("UI_GROUP_NOTHING_FOUND")}</p>
      )}
    </>
  );
}

/** Escape empties the search first, and closes what it stands in when it is empty. */
function useSearchEscape(search: string, clear: () => void) {
  const input = useRef<HTMLInputElement>(null);
  const latest = useRef(clear);
  useEffect(() => {
    latest.current = clear;
  });
  const isFilled = search !== "";
  useEffect(() => {
    if (!isFilled) return undefined;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape" || event.target !== input.current) return;
      event.stopPropagation();
      latest.current();
    }
    // On the window: before the listener Radix has on the document.
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [isFilled]);
  return input;
}
