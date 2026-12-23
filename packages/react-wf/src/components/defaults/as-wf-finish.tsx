import type { CSSProperties, ReactNode } from "react";
import { useAsLocale } from "@atscript/react-form";
import type { WfButton, WfMessage } from "@atscript/ui-core/wf";
import { useWfFinish, type UseWfFinishOptions, type UseWfFinishReturn } from "../../hooks";

export interface AsWfFinishProps extends UseWfFinishOptions {
  /** Instead of the message. */
  renderMessage?: ((state: { message: WfMessage }) => ReactNode) | undefined;
  /** Instead of the text that counts down. */
  renderCountdown?:
    | ((state: {
        secondsRemaining: number;
        totalSeconds: number;
        skip: () => void;
        cancel: () => void;
      }) => ReactNode)
    | undefined;
  /** Instead of the button that skips or cancels the countdown. */
  renderSkip?:
    | ((state: {
        button: NonNullable<UseWfFinishReturn["skipButton"]>;
        trigger: () => void;
      }) => ReactNode)
    | undefined;
  /** Instead of the primary button. */
  renderPrimary?: ((state: { button: WfButton; trigger: () => void }) => ReactNode) | undefined;
  /** Instead of each other button. */
  renderOption?:
    | ((state: { button: WfButton; index: number; trigger: () => void }) => ReactNode)
    | undefined;
}

/** The end of a workflow: its message, and a redirect, a countdown to one, or buttons. */
export function AsWfFinish({
  renderMessage,
  renderCountdown,
  renderSkip,
  renderPrimary,
  renderOption,
  ...options
}: AsWfFinishProps) {
  const { t } = useAsLocale();
  const { next, message, skipButton, primary, actionsRef, trigger, onKeyDown, ...finish } =
    useWfFinish(options);
  if (next?.trigger === "immediate") {
    return (
      <span className="as-sr-only" aria-live="polite">
        {t("UI_WF_REDIRECTING")}
      </span>
    );
  }
  return (
    <div className="as-wf-finish" onKeyDown={onKeyDown}>
      {message &&
        (renderMessage ? (
          renderMessage({ message })
        ) : (
          <div className="as-wf-finish-message" data-level={message.level} role="status">
            {message.text}
          </div>
        ))}

      {next?.trigger === "auto" && !finish.autoCancelled && (
        <>
          {skipButton && (
            <div className="as-wf-finish-actions">
              {renderSkip ? (
                renderSkip({ button: skipButton, trigger: finish.skipAuto })
              ) : (
                <button
                  type="button"
                  className="as-wf-finish-skip"
                  style={{ "--progress-duration": `${next.timeoutMs}ms` } as CSSProperties}
                  onClick={finish.skipAuto}
                >
                  <span className="as-wf-finish-skip-fill" />
                  <span className="as-wf-finish-skip-label">{skipButton.label}</span>
                </button>
              )}
            </div>
          )}
          {renderCountdown ? (
            renderCountdown({
              secondsRemaining: finish.secondsRemaining,
              totalSeconds: finish.totalSeconds,
              skip: finish.skipAuto,
              cancel: finish.cancelAuto,
            })
          ) : (
            <div className="as-wf-finish-countdown" aria-live="polite">
              {t("UI_WF_CONTINUING_IN", { seconds: finish.secondsRemaining })}
            </div>
          )}
        </>
      )}

      {next?.trigger === "manual" && (
        <div ref={actionsRef} className="as-wf-finish-actions">
          {primary &&
            (renderPrimary ? (
              renderPrimary({ button: primary, trigger: () => trigger(primary) })
            ) : (
              <button
                type="button"
                className="as-wf-finish-primary"
                onClick={() => trigger(primary)}
              >
                {primary.label}
              </button>
            ))}
          {finish.options.map((button, index) => (
            <Option
              // The buttons come with the payload as a whole.
              key={index}
              button={button}
              index={index}
              trigger={() => trigger(button)}
              render={renderOption}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function Option({
  render,
  ...state
}: {
  button: WfButton;
  index: number;
  trigger: () => void;
  render: AsWfFinishProps["renderOption"];
}) {
  if (render) return render(state);
  return (
    <button type="button" className="as-wf-finish-option" onClick={state.trigger}>
      {state.button.label}
    </button>
  );
}
