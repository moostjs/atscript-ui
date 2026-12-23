import { useAsWindowScrollbar } from "../../hooks";

/** The scrollbar of a window table. */
export function WindowScrollbar() {
  const { visible, dragging, trackProps, thumbProps } = useAsWindowScrollbar();
  if (!visible) return null;
  return (
    <div className="as-window-scrollbar">
      <div {...trackProps} className="as-window-scrollbar-track">
        <div
          {...thumbProps}
          className="as-window-scrollbar-thumb"
          data-active={dragging || undefined}
        />
      </div>
    </div>
  );
}
