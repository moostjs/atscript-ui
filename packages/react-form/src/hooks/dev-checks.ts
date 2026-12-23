import { useEffect, useState } from "react";
import { DEV } from "@atscript/ui";

/** So many renders in a row with another value are no change of the app's data any more. */
const LIMIT = 3;

/** In development: says once when `value` is another one at every render. */
export function useSaysWhenNew(value: unknown, message: string): void {
  const [check] = useState(() => createCheck(value));
  useEffect(() => {
    if (DEV && check(value)) console.error(`[react-form] ${message}`);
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

/** In development: refuses data the form cannot edit in place. */
export function refuseFrozen(formData: object): void {
  if (!DEV) return;
  const { value } = formData as { value?: unknown };
  if (Object.isFrozen(formData) || (typeof value === "object" && value && Object.isFrozen(value))) {
    throw new Error(
      "[react-form] The form's data is frozen, as state of Redux or Immer is, and a form edits " +
        "its data in place. Give `useAsFormDef(type, { value })` the record: it makes a copy.",
    );
  }
}
