import {
  AsAction,
  AsArray,
  AsCheckbox,
  AsDate,
  AsDatetime,
  AsDecimal,
  AsInput,
  AsMultiSelect,
  AsNumber,
  AsObject,
  AsParagraph,
  AsRadio,
  AsRef,
  AsSelect,
  AsTime,
  AsTuple,
  AsUnion,
} from "../components/defaults";
import type { TAsTypeComponents } from "../components/types";

/**
 * Our component for every field type, for the `types` of `<AsForm>`. Make it once, outside your
 * components, and add your own: `{ ...createDefaultTypes(), rating: Stars }`.
 */
export function createDefaultTypes(): TAsTypeComponents {
  return {
    text: AsInput,
    textarea: AsInput,
    password: AsInput,
    number: AsNumber,
    decimal: AsDecimal,
    select: AsSelect,
    multiselect: AsMultiSelect,
    tags: AsMultiSelect,
    radio: AsRadio,
    checkbox: AsCheckbox,
    paragraph: AsParagraph,
    action: AsAction,
    object: AsObject,
    array: AsArray,
    union: AsUnion,
    tuple: AsTuple,
    ref: AsRef,
    date: AsDate,
    datetime: AsDatetime,
    time: AsTime,
  };
}
