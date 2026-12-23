import { AsFieldShell } from "@atscript/react-form";
import type { ConsentSegment } from "@atscript/ui-core/aooth";
import { useAsConsentArray, type AsConsentArrayProps } from "../hooks";

/**
 * Consents to tick, for a `string[]` field: the ids of the ticked ones, in the order of the
 * clicks. A required one that is missing says so below its own row.
 */
export function AsConsentArray(props: AsConsentArrayProps) {
  const { rows, groupProps, label, showsErrors } = useAsConsentArray(props);
  if (!rows.length) return null;
  return (
    <AsFieldShell
      {...props}
      label={label}
      // Each row has its own message.
      error={undefined}
      className={showsErrors ? `${props.className} error` : props.className}
      fieldClass="as-consent-array"
    >
      <div className="as-consent-array-group" {...groupProps}>
        {rows.map(({ item, segments, error, errorId, inputProps }) => (
          <div key={item.id} className="as-consent-array-item">
            <label htmlFor={inputProps.id} className="as-consent-array-row">
              <input {...inputProps} type="checkbox" />
              <span className={`as-consent-array-text${item.required ? " required" : ""}`}>
                {segments.map((segment, index) => (
                  // The parts of one text.
                  <Segment key={index} segment={segment} />
                ))}
              </span>
            </label>
            {error && (
              <div id={errorId} className="as-error-slot" role="alert">
                {error}
              </div>
            )}
          </div>
        ))}
      </div>
    </AsFieldShell>
  );
}

function Segment({ segment }: { segment: ConsentSegment }) {
  if (segment.kind === "text") return segment.value;
  return (
    <a
      href={segment.href}
      target="_blank"
      rel="noopener noreferrer"
      className="as-consent-array-link"
      onClick={(event) => event.stopPropagation()}
    >
      {segment.label}
    </a>
  );
}
