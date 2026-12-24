import { AsFieldShell, selectOnFocus, type AsComponentProps } from "@atscript/react-form";
import { boxClass, leavesGroup } from "./leaves-group";

const stepClass =
  "c8-flat appearance-none border-0 px-$m h-full cursor-pointer text-body-l leading-none rounded-none disabled-soft";

/** A number, not below 0, with a button on each side. */
export function DemoNumberStepper(props: AsComponentProps<number | null>) {
  const { value, onChange, onBlur, disabled, readonly, inputId, name, label, error } = props;
  const current = value ?? 0;
  const set = (next: number) => onChange(Math.max(0, next));
  const locked = disabled || readonly;
  return (
    <AsFieldShell {...props} data-testid="demo-number-stepper">
      <div
        className={boxClass(error, "inline-flex items-stretch w-fit overflow-hidden h-fingertip-m")}
        onBlur={leavesGroup(onBlur)}
      >
        <button
          type="button"
          className={stepClass}
          aria-label="Decrement"
          disabled={locked || current <= 0}
          onClick={() => set(current - 1)}
        >
          −
        </button>
        <input
          id={inputId}
          type="number"
          className="demo-stepper-input !w-[4em] !h-full !bg-transparent !border-0 !rounded-none !outline-none !ring-0 !shadow-none !px-$xs !layer-0 text-center !text-scope-dark-0 dark:!text-scope-light-0 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:m-0 [&::-webkit-inner-spin-button]:m-0 disabled:!text-current/40 disabled:!cursor-not-allowed border-l-1 border-r-1 border-current/20"
          value={value ?? ""}
          min="0"
          placeholder={props.placeholder}
          name={name}
          disabled={disabled}
          readOnly={readonly}
          aria-required={props.required || undefined}
          aria-invalid={!!error || undefined}
          aria-describedby={props.ariaDescribedBy}
          aria-label={label ? undefined : name}
          onFocus={selectOnFocus}
          onChange={({ target }) =>
            target.value === "" ? onChange(null) : set(Number(target.value))
          }
        />
        <button
          type="button"
          className={stepClass}
          aria-label="Increment"
          disabled={locked}
          onClick={() => set(current + 1)}
        >
          +
        </button>
      </div>
    </AsFieldShell>
  );
}
