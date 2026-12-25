import { useEffect, useLayoutEffect, useState } from "react";
import { DEV } from "@atscript/ui";

/** So many renders in a row with another value are no change of the app's data any more. */
const LIMIT = 3;

/** In development: says once when `value` is another one at every render. */
export function useSaysWhenNew(value: unknown, message: string): void {
  const [check] = useState(() => createCheck(value));
  useEffect(() => {
    if (DEV && check(value)) console.error(`[atscript-ui] ${message}`);
  });
}

function createCheck(first: unknown): (value: unknown) => boolean {
  let last = first;
  let changes = 0;
  return (value) => {
    changes = Object.is(value, last) ? 0 : changes + 1;
    last = value;
    return changes === LIMIT;
  };
}

/** The forms on the page by their data: whether one has edits. */
const editedForms = new WeakMap<object, () => boolean>();

/** In development: lets {@link sayWhenEdited} find the form of `formData`. */
export function useKnowsEdits(formData: object | undefined, isDirty: () => boolean): void {
  useLayoutEffect(() => {
    if (!DEV || !formData) return undefined;
    editedForms.set(formData, isDirty);
    return () => void editedForms.delete(formData);
  }, [formData, isDirty]);
}

/** In development, once other data is in the form: says so when it had unsaved edits. */
export function sayWhenEdited(formData: object): void {
  if (!DEV || !editedForms.get(formData)?.()) return;
  console.error(
    "[atscript-ui] `useAsFormDef` got other data while the form had edits. It replaced them, and " +
      "the form still compares with the data from before, so the next save fails when it sends a " +
      "version. For a row that is read again, hand it to `form.rebaseOnto`; for another record, " +
      "give the component a `key`.",
  );
}

/** In development: refuses data the form cannot edit in place. */
export function refuseFrozen(formData: object): void {
  if (!DEV) return;
  const { value } = formData as { value?: unknown };
  if (Object.isFrozen(formData) || (typeof value === "object" && value && Object.isFrozen(value))) {
    throw new Error(
      "[atscript-ui] The form's data is frozen, as state of Redux or Immer is, and a form edits " +
        "its data in place. Give `useAsFormDef(type, { data })` the record: it makes a copy.",
    );
  }
}
