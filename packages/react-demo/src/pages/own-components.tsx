import { isObjectField, optKey, optLabel } from "@atscript/ui";
import {
  AsFieldScope,
  AsFormRoot,
  fieldOf,
  useAsArray,
  useAsField,
  useAsForm,
  useAsFormContext,
  useAsFormDef,
  useAsFormState,
  useAsNumberInput,
  useAsPicker,
  useAsTextInput,
  type FormFieldDef,
} from "@atscript/react-form";
import { useRef, useState } from "react";
import { ChangeTrackingOrder } from "@atscript/vue-demo/src/client/pages/forms-demo/schemas/change-tracking.as";

// Not one component and not one class of ours: hooks, and the markup of this page.

const ORDER = {
  reference: "ORD-1",
  status: "draft" as const,
  priority: false,
  address: { street: "1 Market St", city: "Oslo", postcode: "0150" },
  items: [{ sku: "SKU-1", description: "Widget", qty: 3 }],
  version: 1,
};

export default function Page() {
  const { def, formData } = useAsFormDef(ChangeTrackingOrder, { value: ORDER, mode: "edit" });
  const [sent, setSent] = useState<unknown>();
  const form = useAsForm({
    def,
    formData,
    trackChanges: true,
    onSubmit: () => setSent(form.getPatch()),
  });
  return (
    <main style={{ maxWidth: "40em", margin: "2em auto", padding: "0 1em" }}>
      <h1>An order, with our own components</h1>
      <AsFormRoot form={form}>
        <form {...form.formProps} data-testid="own-form">
          <TextField field={fieldOf(def, "reference")} />
          <StatusField field={fieldOf(def, "status")} />
          <CheckField field={fieldOf(def, "priority")} />
          <ObjectFields field={fieldOf(def, "address")} />
          <Lines field={fieldOf(def, "items")} />
          <Footer />
        </form>
      </AsFormRoot>
      <pre data-testid="own-sent">{JSON.stringify(sent, null, 2)}</pre>
    </main>
  );
}

function TextField({ field }: { field: FormFieldDef }) {
  const { value, onChange, type, autocomplete, onBlur, label, required, error, inputId, errorId } =
    useAsField<string>(field);
  return (
    <p>
      <label htmlFor={inputId}>
        {label}
        {required && " *"}
      </label>{" "}
      <input
        {...useAsTextInput(value, onChange, { type, autocomplete }).inputProps}
        type={type}
        autoComplete={autocomplete}
        id={inputId}
        onBlur={onBlur}
        aria-invalid={!!error}
        aria-describedby={error ? errorId : undefined}
      />
      {error && (
        <em id={errorId} role="alert">
          {error}
        </em>
      )}
    </p>
  );
}

function NumberField({ field }: { field: FormFieldDef }) {
  const props = useAsField<number>(field);
  const { inputProps } = useAsNumberInput(props);
  return (
    <p>
      <label htmlFor={props.inputId}>{props.label}</label>{" "}
      <input {...inputProps} id={props.inputId} inputMode="decimal" />
      {props.error && <em role="alert">{props.error}</em>}
    </p>
  );
}

function CheckField({ field }: { field: FormFieldDef }) {
  const { value, onChange, onBlur, label } = useAsField<boolean>(field);
  return (
    <p>
      <label>
        <input
          type="checkbox"
          checked={value ?? false}
          onChange={(event) => onChange(event.target.checked)}
          onBlur={onBlur}
        />{" "}
        {label}
      </label>
    </p>
  );
}

/** A dropdown made of the list hook and a plain popup. */
function StatusField({ field }: { field: FormFieldDef }) {
  const { value, onChange, onBlur, label, options = [], inputId } = useAsField<string>(field);
  const [open, setOpen] = useState(false);
  const current = options.find((option) => optKey(option) === value);
  const { inputProps, listProps, getOptionProps } = useAsPicker({
    items: options,
    getKey: optKey,
    isSelected: (option) => option === current,
    onPick: (option) => onChange(optKey(option)),
    open,
    onOpenChange: setOpen,
  });
  return (
    <p style={{ position: "relative" }}>
      <label htmlFor={inputId}>{label}</label>{" "}
      <input
        {...inputProps}
        id={inputId}
        readOnly
        value={current ? optLabel(current) : ""}
        onClick={() => setOpen(true)}
        onBlur={() => {
          setOpen(false);
          onBlur();
        }}
      />
      {open && (
        <span
          {...listProps}
          style={{
            position: "absolute",
            top: "100%",
            left: 0,
            zIndex: 1,
            background: "Canvas",
            border: "1px solid",
          }}
          // The focus stays in the input.
          onMouseDown={(event) => event.preventDefault()}
        >
          {options.map((option, index) => {
            const props = getOptionProps(option, index);
            return (
              <span
                {...props}
                key={optKey(option)}
                style={{
                  display: "block",
                  fontWeight: props["data-highlighted"] === "" ? 700 : 400,
                }}
              >
                {optLabel(option)}
              </span>
            );
          })}
        </span>
      )}
    </p>
  );
}

const kinds: Record<string, typeof TextField> = { text: TextField, number: NumberField };

function ObjectFields({ field, onRemove }: { field: FormFieldDef; onRemove?: () => void }) {
  const { title, position, readonly } = useAsField(field);
  const fields = isObjectField(field) ? field.objectDef.fields : [];
  return (
    <fieldset disabled={readonly}>
      <legend>{title ?? field.name}</legend>
      <AsFieldScope position={position}>
        {fields.map((inner) => {
          const Field = kinds[inner.type] ?? TextField;
          return <Field key={inner.path} field={inner} />;
        })}
      </AsFieldScope>
      {onRemove && (
        <button type="button" onClick={onRemove}>
          Remove line
        </button>
      )}
    </fieldset>
  );
}

function Lines({ field }: { field: FormFieldDef }) {
  const { title, position, error } = useAsField(field);
  const { rows, addItem, canAdd, canRemove } = useAsArray(field, { position });
  const add = useRef<HTMLButtonElement>(null);
  return (
    <section>
      <h2>{title}</h2>
      {error && <em role="alert">{error}</em>}
      <AsFieldScope position={position}>
        {rows.map((row) => (
          <ObjectFields
            key={row.key}
            field={row.field}
            onRemove={
              canRemove
                ? () => {
                    row.remove();
                    add.current?.focus();
                  }
                : undefined
            }
          />
        ))}
      </AsFieldScope>
      <button ref={add} type="button" disabled={!canAdd} onClick={() => addItem()}>
        Add line
      </button>
    </section>
  );
}

function Footer() {
  const { revert } = useAsFormContext();
  const isDirty = useAsFormState((state) => state.isDirty);
  return (
    <p>
      <button type="submit" disabled={!isDirty}>
        Send
      </button>{" "}
      <button type="button" disabled={!isDirty} onClick={() => void revert()}>
        Undo
      </button>
    </p>
  );
}
