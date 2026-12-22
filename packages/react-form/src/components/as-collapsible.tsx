import { formatIndexedLabelParts } from "@atscript/ui";
import { cx } from "../hooks/class-names";
import { useAsLocale } from "../hooks/use-as-locale";
import { useAsSection } from "../hooks/use-as-section";
import { hiddenStyle } from "./internal/hidden-style";
import type { TAsCollapsibleProps } from "./types";

/**
 * A section of a form that opens and closes, for an object, an array or a tuple; or the "Add …"
 * button of an optional one that is not set. The form keeps which sections are open, and counts
 * the errors inside a closed one.
 */
export function AsCollapsible(props: TAsCollapsibleProps) {
  const { optional, optionalEnabled } = props;
  if (optional && !optionalEnabled) return <Empty {...props} />;
  return <Section {...props} />;
}

function Empty({
  title,
  description,
  onAdd,
  locked,
  error,
  errorId,
  hidden,
  className,
  empty,
}: TAsCollapsibleProps) {
  const { t } = useAsLocale();
  if (!onAdd || empty !== undefined) {
    return (
      <>
        {empty}
        {error && <SectionError id={errorId} error={error} hidden={hidden} />}
      </>
    );
  }
  return (
    <div className={cx("as-object-empty as-grid-item", className)} style={hiddenStyle(hidden)}>
      <button
        type="button"
        className="as-object-empty-add"
        disabled={locked}
        aria-describedby={error ? errorId : undefined}
        onClick={() => onAdd()}
      >
        <span className="i-as-field-fill as-object-empty-add-icon" aria-hidden="true" />
        {t("UI_FORM_ADD", { item: title })}
      </button>
      {description && <p className="as-collapsible-description">{description}</p>}
      {error && <SectionError id={errorId} error={error} />}
    </div>
  );
}

function SectionError({ id, error, hidden }: { id?: string; error: string; hidden?: boolean }) {
  return (
    <div id={id} className="as-collapsible-error" role="alert" style={hiddenStyle(hidden)}>
      {error}
    </div>
  );
}

function Section(props: TAsCollapsibleProps) {
  const { ref, className, title, description, level, path, defaultOpen, error, hidden } = props;
  const { arrayIndex, isDirty, titleExtras, badges, actions, children } = props;
  const { t } = useAsLocale();
  const { isOpen, setOpen, errorCount } = useAsSection({ path, level, defaultOpen });
  const label = formatIndexedLabelParts(title, arrayIndex);
  const Heading = level <= 1 ? "h3" : "h4";
  const dirty = isDirty ? "" : undefined;
  return (
    <details
      ref={ref}
      style={hiddenStyle(hidden)}
      open={isOpen}
      className={cx(sectionClass(level), "as-grid-item", className)}
      data-object-level={level}
      data-dirty={dirty}
      // The browser opens a section too, when its search finds a text inside.
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary className="as-collapsible-summary group">
        <div className="as-collapsible-header">
          <div className="as-collapsible-title-row">
            <Heading
              className={level <= 1 ? "as-collapsible-title" : "as-collapsible-title-nested"}
              data-dirty={dirty}
            >
              {label?.base}
              {label?.suffix && (
                <span className="as-collapsible-title-index">&nbsp;{label.suffix}</span>
              )}
            </Heading>
            {titleExtras}
          </div>
          {description && <p className="as-collapsible-description">{description}</p>}
        </div>
        {badges}
        {actions}
        {!isOpen && errorCount > 0 && (
          <span
            className="as-collapsible-error-badge"
            aria-label={t(
              errorCount === 1 ? "UI_FORM_ERRORS_INSIDE_ONE" : "UI_FORM_ERRORS_INSIDE",
              { count: errorCount },
            )}
          >
            {errorCount}
          </span>
        )}
        <span
          className={cx("as-collapsible-chevron", !isOpen && "as-collapsible-chevron-collapsed")}
          aria-hidden="true"
        />
      </summary>
      <div className="as-collapsible-body">
        {error && <SectionError error={error} />}
        {children}
      </div>
    </details>
  );
}

/** Odd levels are sections with a line above, even ones cards on alternating backgrounds. */
function sectionClass(level: number): string {
  if (level > 0 && level % 2 === 1) return "as-collapsible-section";
  const layer = level % 4 === 2 ? "as-collapsible-island-even" : "as-collapsible-island-odd";
  return cx("as-collapsible-island", layer);
}
