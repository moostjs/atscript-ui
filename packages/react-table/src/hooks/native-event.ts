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
