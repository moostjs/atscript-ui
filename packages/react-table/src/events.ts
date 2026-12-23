import type { SyntheticEvent } from "react";

/**
 * React's event for a function of the core. Not `event.nativeEvent`: its `currentTarget` is the
 * element React listens on, not the one with the handler.
 */
export function asCoreEvent<E extends Event>(event: SyntheticEvent<Element, E>): E {
  return event as unknown as E;
}

/** The browser's event, for an app's callback. */
export function nativeOf<E extends Event>(event: E): E {
  return (event as unknown as { nativeEvent?: E }).nativeEvent ?? event;
}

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
