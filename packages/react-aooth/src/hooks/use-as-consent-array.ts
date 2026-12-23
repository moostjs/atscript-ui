import { useMemo, type ChangeEvent, type InputHTMLAttributes } from "react";
import { fieldText, META_LABEL } from "@atscript/ui";
import {
  consentRow,
  consentRule,
  parseConsentText,
  toggleConsent,
  type AsConsentArrayItem,
  type ConsentSegment,
} from "@atscript/ui-core/aooth";
import {
  useAsCustomField,
  useAsGroupUse,
  useAsModelTexts,
  type TAsComponentProps,
  type UseAsGroupUseReturn,
} from "@atscript/react-form";

export interface AsConsentArrayProps extends TAsComponentProps<string[]> {
  /** The consents to ask for. None: the field shows nothing. */
  pendingConsents?: readonly AsConsentArrayItem[] | undefined;
}

/** One consent, with what its checkbox shows. */
export interface AsConsentArrayRow {
  item: AsConsentArrayItem;
  /** Its text, with the links in it. */
  segments: ConsentSegment[];
  /** That it is missing, once the form shows errors. */
  error: string | undefined;
  errorId: string;
  /** For its `<input type="checkbox">`. */
  inputProps: InputHTMLAttributes<HTMLInputElement>;
}

export interface UseAsConsentArrayReturn {
  rows: AsConsentArrayRow[];
  /** For the element around the checkboxes: they are one field, left once. */
  groupProps: UseAsGroupUseReturn;
  /** The field's own label (`@meta.label`); `undefined` when it has none, as each consent has a text. */
  label: string | undefined;
  showsErrors: boolean;
}

const NONE: string[] = [];

/**
 * A group of consents to tick, in a component for a `string[]` field: each with its text and
 * links, and the rule that the required ones are ticked. `<AsConsentArray>` is this hook with our
 * markup.
 */
export function useAsConsentArray(props: AsConsentArrayProps): UseAsConsentArrayReturn {
  const { field, value, onChange, inputId, name, disabled, readonly, pendingConsents } = props;
  const rules = useMemo(() => [consentRule(pendingConsents)], [pendingConsents]);
  const own = useAsCustomField<string[]>({
    path: props.path,
    value: value ?? NONE,
    onChange,
    rules,
  });
  const showsErrors = !!own.error;
  const groupProps = useAsGroupUse(() => {
    own.onBlur();
    props.onBlur();
  });
  const texts = useMemo(
    () => (pendingConsents ?? []).map((item) => ({ item, segments: parseConsentText(item.text) })),
    [pendingConsents],
  );
  const modelT = useAsModelTexts();
  const rows = texts.map(({ item, segments }): AsConsentArrayRow => {
    const { error, errorId, checked, ...row } = consentRow(item, {
      value,
      inputId,
      showErrors: showsErrors,
      describedBy: props.error ? undefined : props.ariaDescribedBy,
    });
    return {
      item,
      segments,
      error,
      errorId,
      inputProps: {
        id: row.inputId,
        name,
        checked,
        disabled: disabled || readonly,
        "aria-required": item.required ? true : undefined,
        "aria-invalid": error ? true : undefined,
        "aria-describedby": row.describedBy,
        onChange: (event: ChangeEvent<HTMLInputElement>) => {
          const ticked = value ?? NONE;
          const next = toggleConsent(ticked, item.id, event.target.checked);
          if (next !== ticked) onChange(next);
        },
      },
    };
  });
  return { rows, groupProps, label: fieldText(field.prop, META_LABEL, modelT), showsErrors };
}
