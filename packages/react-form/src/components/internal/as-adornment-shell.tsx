import type { ReactNode } from "react";
import { cx } from "../../hooks/class-names";
import type { TAsComponentProps } from "../types";

/**
 * The border around an input with an icon, a prefix or a suffix. It shows as soon as the field
 * declares one of them, also while the text is empty (it may come from another field).
 */
export function AsAdornmentShell({
  props,
  className = "as-input-shell",
  children,
}: {
  props: TAsComponentProps;
  className?: string;
  children: ReactNode;
}) {
  const { prefixIcon, prefix, suffix, suffixIcon, error, required, currencyCode, unitCode } = props;
  return (
    <div
      className={cx(className, error && "error", required && "required")}
      title={currencyCode ?? unitCode}
    >
      {prefixIcon && <span className={cx("as-prefix-icon", prefixIcon)} aria-hidden="true" />}
      {prefix && (
        <span className="as-prefix" aria-hidden="true">
          {prefix}
        </span>
      )}
      {children}
      {suffix && (
        <span className="as-suffix" aria-hidden="true">
          {suffix}
        </span>
      )}
      {suffixIcon && <span className={cx("as-suffix-icon", suffixIcon)} aria-hidden="true" />}
    </div>
  );
}

/** `children`, in an {@link AsAdornmentShell} if the field declares an adornment. */
export function Adorned({ props, children }: { props: TAsComponentProps; children: ReactNode }) {
  return props.hasAdornment ? (
    <AsAdornmentShell props={props}>{children}</AsAdornmentShell>
  ) : (
    children
  );
}
