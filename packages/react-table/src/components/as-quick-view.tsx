import { useId, type ReactNode, type SyntheticEvent } from "react";
import { useAsLocale } from "@atscript/react-form/locale";
import type { QuickViewContent } from "@atscript/ui-core/table";
import { useAsQuickView, useAsQuickViewWindow, type UseAsQuickViewReturn } from "../hooks";
import { AsFacts } from "./as-facts";
import { Custom } from "./internal/custom";

export interface AsQuickViewProps {
  /** In place of the facts. */
  renderContent?: ((view: QuickViewContent) => ReactNode) | undefined;
  /** Below them, once the record is there, beside the link to its page. */
  renderFooter?: ((view: QuickViewContent) => ReactNode) | undefined;
}

/**
 * The window with the key facts of a record that a cell names. `<AsTable>` and `<AsWindowTable>`
 * bring it with their `quickView`; a table of your own places it once, anywhere inside
 * `<AsTableRoot>`.
 */
export function AsQuickView(props: AsQuickViewProps) {
  const quickView = useAsQuickView();
  const { content } = quickView;
  return content && <Window key={content.id} {...props} quickView={quickView} view={content} />;
}

interface WindowProps extends AsQuickViewProps {
  quickView: UseAsQuickViewReturn;
  view: QuickViewContent;
}

const stop = (event: SyntheticEvent) => event.stopPropagation();

/** The window of one record, on the page for as long as it is open. */
function Window({ quickView, view, renderContent, renderFooter }: WindowProps) {
  const { t } = useAsLocale();
  const titleId = useId();
  const ref = useAsQuickViewWindow();

  const { phase, title, description, facts, link } = view;
  const loading = phase === "loading";
  const isGone = phase === "none" || phase === "failed";
  const footer = phase === "ready" && renderFooter;
  return (
    <dialog
      ref={ref}
      className="as-quick-view"
      popover="manual"
      tabIndex={-1}
      aria-labelledby={titleId}
      onClick={stop}
      onDoubleClick={stop}
    >
      <div className="as-quick-view-head">
        <h2 id={titleId} className="as-quick-view-title">
          {title}
        </h2>
        {description !== undefined && (
          <p className="as-quick-view-description">
            {description === null && loading ? (
              <span className="as-facts-bar" />
            ) : (
              (description ?? "\u00a0")
            )}
          </p>
        )}
        <button
          type="button"
          className="as-close-btn as-quick-view-close"
          aria-label={t("UI_CLOSE")}
          onClick={quickView.close}
        >
          <span className="i-as-close" aria-hidden="true" />
        </button>
      </div>
      {!isGone && (facts.length > 0 || renderContent) && (
        <div className="as-quick-view-body">
          {renderContent ? (
            <Custom render={renderContent} state={view} />
          ) : (
            <AsFacts facts={facts} loading={loading} />
          )}
        </div>
      )}
      <div role="status">
        {loading && <span className="as-sr-only">{t("UI_TABLE_QUICK_VIEW_LOADING")}</span>}
        {phase === "none" && (
          <div className="as-quick-view-body as-quick-view-note">
            {t("UI_TABLE_QUICK_VIEW_NONE")}
          </div>
        )}
        {phase === "failed" && (
          <div className="as-quick-view-body as-quick-view-note">
            <span className="i-as-warning as-analytical-table-note-icon" aria-hidden="true" />
            <span className="as-analytical-table-note-text">{t("UI_TABLE_QUICK_VIEW_FAILED")}</span>
            <button
              type="button"
              className="as-analytical-table-note-btn"
              onClick={({ currentTarget }) => {
                // The button goes; the window keeps the focus.
                currentTarget.closest("dialog")?.focus({ preventScroll: true });
                quickView.retry();
              }}
            >
              {t("UI_GROUP_TRY_AGAIN")}
            </button>
          </div>
        )}
      </div>
      {(link || footer) && (
        <div className="as-quick-view-foot">
          {link && (
            <a className="as-quick-view-link" href={link.href} onClick={quickView.onLinkClick}>
              {link.text}
            </a>
          )}
          {footer && <Custom render={footer} state={view} />}
        </div>
      )}
    </dialog>
  );
}
