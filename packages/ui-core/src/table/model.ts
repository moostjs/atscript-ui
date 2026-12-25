import { computed, type Ref } from "../reactivity";
import { createEchoes } from "./echoes";

export interface ModelOptions<T> {
  same: (a: T, b: T) => boolean;
  /** What comes in and what goes out are copies: an app may edit its own in place. */
  copy: (value: T) => T;
  /** A change of the table. */
  tell: (value: T) => void;
}

/** A part of a table that an app holds too. */
export interface TableModel<T> {
  /** For the table: what is written is read back at once. */
  ref: Ref<T>;
  /** The app's value of now. */
  take: (value: T | undefined) => void;
}

/**
 * A model of the table with an app's value, kept in `own`. The table owns it: another value of the
 * app is taken over, a change the app ignores stays. So a URL that is restored, for example, changes
 * several models in one go and needs no render of the app in between. An older value the table told
 * of, which arrives while a newer one is on its way, is not taken over.
 *
 * `given`: the app's first value, `undefined` while it holds none.
 */
export function createModel<T>(
  own: Ref<T>,
  given: T | undefined,
  { same, copy, tell }: ModelOptions<T>,
): TableModel<T> {
  let seen = given === undefined ? given : copy(given);
  const echoes = createEchoes(same);
  return {
    ref: computed<T>({
      get: () => own.value,
      set(next) {
        if (Object.is(next, own.value)) return;
        own.value = next;
        if (seen !== undefined) echoes.sent(next);
        tell(copy(next));
      },
    }),
    take(next) {
      // A literal in a template is another object with the same content at every render.
      if (next === undefined || (seen !== undefined && same(next, seen))) return;
      seen = copy(next);
      if (echoes.isLate(seen)) return;
      if (!same(seen, own.value)) own.value = seen;
    },
  };
}
