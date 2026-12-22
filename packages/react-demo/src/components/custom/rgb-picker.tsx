import { AsFieldShell, useAsTuple, type TAsComponentProps } from "@atscript/react-form";
import { cardClass, leavesGroup } from "./leaves-group";

type Rgb = [number, number, number];
const CHANNELS = ["R", "G", "B"];
const toHex = (channel: number) => channel.toString(16).padStart(2, "0");

/** A tuple of three numbers as one widget: a slider each, and the color they make. */
export function DemoRgbPicker(props: TAsComponentProps<Rgb>) {
  const { field, value, onChange, onBlur, disabled, readonly, inputId } = props;
  // Fills the positions of a new form.
  useAsTuple(field);
  const channels = CHANNELS.map((_name, index) => value?.[index] ?? 0) as Rgb;
  return (
    <AsFieldShell {...props} data-testid="demo-rgb-picker">
      <div
        className={cardClass(props.error, "flex items-center gap-$m")}
        aria-describedby={props.ariaDescribedBy}
        aria-invalid={!!props.error || undefined}
        onBlur={leavesGroup(onBlur)}
      >
        <div className="flex-1 flex flex-col gap-$xs">
          {CHANNELS.map((name, index) => (
            <div key={name} className="grid grid-cols-[1.25em_1fr_2.25em] items-center gap-$s">
              <span className="text-callout font-600">{name}</span>
              <input
                id={index === 0 ? inputId : undefined}
                type="range"
                min="0"
                max="255"
                className="w-full cursor-pointer disabled-soft disabled:cursor-not-allowed"
                value={channels[index]}
                disabled={disabled}
                readOnly={readonly}
                aria-label={`${name} channel`}
                onChange={(event) =>
                  onChange(channels.with(index, Number(event.target.value)) as Rgb)
                }
              />
              <span className="text-right text-callout text-current-muted [font-variant-numeric:tabular-nums]">
                {channels[index]}
              </span>
            </div>
          ))}
        </div>
        <div className="flex flex-col items-center gap-$xs flex-none w-[5em]">
          <div
            className="demo-rgb-swatch size-[4em] rounded-r2 border-1 border-current/20 shadow-popup"
            style={{ backgroundColor: `rgb(${channels.join(", ")})` }}
            aria-hidden="true"
          />
          <code className="text-callout text-current-muted font-mono">
            #{channels.map(toHex).join("")}
          </code>
        </div>
      </div>
    </AsFieldShell>
  );
}
