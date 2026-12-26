import { Fragment } from "react";
import {
  groupOptions,
  optDescription,
  optKey,
  optLabel,
  optionValue,
  str,
  type TFormEntryOptions,
} from "@atscript/ui";
import { ariaProps } from "../internal/control-props";
import type { AsComponentProps } from "../types";
import { AsFieldShell } from "./as-field-shell";

/** One of a few options, all of them shown. */
export function AsRadio(props: AsComponentProps) {
  const { options, inputId, label, readonly } = props;
  return (
    <AsFieldShell
      {...props}
      fieldClass="as-radio-field"
      hideEmptyPlaceholder
      renderHeader={() => (
        <span id={inputId} className="as-field-label">
          {label}
        </span>
      )}
    >
      <div
        className="as-radio-group"
        role="radiogroup"
        aria-labelledby={inputId}
        aria-readonly={readonly || undefined}
        {...ariaProps(props)}
      >
        {groupOptions(options).map((part, at) => {
          const id = `${inputId}-${at}`;
          const choices = part.options.map((option, index) => (
            <Choice
              key={`${index}:${optKey(option)}`}
              field={props}
              option={option}
              id={`${id}-${index}`}
            />
          ));
          if (!part.group) return <Fragment key={at}>{choices}</Fragment>;
          return (
            <div key={at} className="as-radio-section" role="group" aria-labelledby={`${id}-group`}>
              <span id={`${id}-group`} className="as-radio-heading">
                {part.group}
              </span>
              {choices}
            </div>
          );
        })}
      </div>
    </AsFieldShell>
  );
}

interface ChoiceProps {
  field: AsComponentProps;
  option: TFormEntryOptions;
  /** What the ids of its texts begin with. */
  id: string;
}

function Choice({ field, option, id }: ChoiceProps) {
  const { value, onChange, onBlur, path, disabled, readonly } = field;
  const checked = value != null && optKey(option) === str(value);
  const description = optDescription(option);
  return (
    <label>
      <input
        type="radio"
        value={optKey(option)}
        checked={checked}
        onChange={() => {
          onChange(optionValue(option));
          onBlur();
        }}
        onBlur={onBlur}
        // The path: radios of one name are one group, also in two rows of an array.
        name={path}
        // The browser lets a read-only radio be changed. The checked one can take focus.
        disabled={disabled || (readonly && !checked)}
        aria-labelledby={description && `${id}-label`}
        aria-describedby={description && `${id}-desc`}
      />
      {/* Inside the label, so a click on the sentence chooses the option; the name of the radio
          is the first span alone. */}
      {description ? (
        <>
          <span id={`${id}-label`}>{optLabel(option)}</span>
          <span id={`${id}-desc`} className="as-radio-description">
            {description}
          </span>
        </>
      ) : (
        optLabel(option)
      )}
    </label>
  );
}
