import type {
  DragEvent as ReactDragEvent,
  KeyboardEvent as ReactKeyboardEvent,
  MouseEvent as ReactMouseEvent,
  PointerEvent as ReactPointerEvent,
  SyntheticEvent,
} from "react";

/** The user's event that ran an action or opened a row. */
export type AsTableEvent = ReactKeyboardEvent | ReactMouseEvent;

/**
 * React's event for a function of the core. Not `event.nativeEvent`: its `currentTarget` is the
 * element React listens on, not the one with the handler.
 */
export function asCoreEvent<E extends Event>(event: SyntheticEvent<Element, E>): E {
  return event as unknown as E;
}

/** The event the core was given by {@link asCoreEvent}, for an app's callback. */
export const reactEventOf = <E extends Event | undefined>(event: E) =>
  event as unknown as E extends Event ? AsTableEvent : undefined;

type ReactArgument<A> = A extends KeyboardEvent
  ? ReactKeyboardEvent
  : A extends DragEvent
    ? ReactDragEvent
    : A extends PointerEvent
      ? ReactPointerEvent
      : A extends MouseEvent
        ? ReactMouseEvent
        : "event" extends keyof A
          ? Omit<A, "event"> & { event?: AsTableEvent | undefined }
          : A;

/** An object of the core whose functions get React's events. */
export type ForReact<T> = {
  [K in keyof T]: T[K] extends (...args: infer P) => infer R
    ? (...args: { [I in keyof P]: ReactArgument<P[I]> }) => R
    : T[K];
};

/** `source` with React's events in the types of its functions: see {@link asCoreEvent}. */
export const forReact = <T>(source: T): ForReact<T> => source as unknown as ForReact<T>;

/**
 * Whether it comes from the element with the handler or from below it in the page. React sends the
 * events of a menu or a dialog also to what rendered it, wherever in the page that is.
 */
export const isInside = (event: SyntheticEvent): boolean =>
  event.currentTarget.contains(event.target as Node);

/** React does not send these on to the parents, and tells of a way into a menu and out of it. */
const BY_ELEMENT = /^on(Mouse|Pointer)(Enter|Leave)$/;

/** `attributes` with handlers that hear only of what {@link isInside}. */
export function onlyInside<T extends object>(attributes: T): T {
  const own = Object.entries(attributes).map(([name, value]: [string, unknown]) => {
    if (typeof value !== "function" || !/^on[A-Z]/.test(name) || BY_ELEMENT.test(name)) {
      return [name, value];
    }
    return [name, (event: SyntheticEvent) => (isInside(event) ? value(event) : undefined)];
  });
  return Object.fromEntries(own) as T;
}
