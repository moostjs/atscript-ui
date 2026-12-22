import type { KeyboardEvent } from "react";

/**
 * Whether a key belongs to an input method, which composes a character with it. Safari ends the
 * composition before the Enter that confirms it, and only its `keyCode` (229) tells.
 */
export function isComposing({ nativeEvent }: KeyboardEvent): boolean {
  return nativeEvent.isComposing || nativeEvent.keyCode === 229;
}
