/**
 * Asks a function of the app about one row, or one field: what it says, or `otherwise` when it
 * throws. Then the answer of that one alone is missing. Without this a computed would throw, and say
 * after it what it said before: the rows of before would stay on the page, while a click acts on the
 * new ones.
 */
export type AskApp = <T>(name: string, ask: () => T, otherwise: T) => T;

/** `onError` hears of each message once per function, after the render or the computed that asked. */
export function createAskApp(
  onError: (error: unknown, name: string) => void = logTableError,
): AskApp {
  const reported = new Set<string>();
  return (name, ask, otherwise) => {
    try {
      return ask();
    } catch (error) {
      const key = `${name}: ${String(error)}`;
      if (!reported.has(key)) {
        reported.add(key);
        queueMicrotask(() => onError(error, name));
      }
      return otherwise;
    }
  };
}

/** Tells the console which function of a table threw. */
export function logTableError(error: unknown, name: string): void {
  console.error(`[atscript-ui] \`${name}\` of a table threw for a row.`, error);
}

/** Tells the console which function of a form threw: `name` says of which field, too. */
export function logFormError(error: unknown, name: string): void {
  console.error(`[atscript-ui] The ${name} threw.`, error);
}
