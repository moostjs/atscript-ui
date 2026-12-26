/**
 * Loads a part of our code that is a chunk of its own, as often as it is asked for until it is there.
 *
 * A browser keeps a module that failed to load: the same import fails again without a request. So
 * the next call asks for it with another query. Safari does not tell the address; there the page
 * has to be loaded anew.
 *
 * `isWhole`: a bundler may give what is in a chunk other names, which its own `import()` knows alone.
 */
export function loadAgain<T extends object>(
  load: () => Promise<T>,
  isWhole: (part: T) => boolean,
): () => Promise<T> {
  let nextAddress: string | undefined;
  let tries = 0;
  return async () => {
    if (nextAddress === undefined) {
      try {
        return await load();
      } catch (error) {
        nextAddress = addressAfter(error, ++tries);
        throw error;
      }
    }
    try {
      const part = (await import(/* webpackIgnore: true */ /* @vite-ignore */ nextAddress)) as T;
      if (isWhole(part)) return part;
    } catch (error) {
      nextAddress = addressAfter(error, ++tries) ?? nextAddress;
      throw error;
    }
    // It will not get another shape: only a new page can load it.
    throw new Error("[atscript-ui] A part of the page could not be loaded again.");
  };
}

/** The address of the module in the error of Chrome and Firefox, with another query. */
export function addressAfter(error: unknown, attempt: number): string | undefined {
  const message = error instanceof Error ? error.message : "";
  const found = /dynamically imported module: (https?:\S+)$/iu.exec(message)?.[1];
  if (found === undefined) return undefined;
  const address = new URL(found);
  address.searchParams.set("retry", String(attempt));
  return address.href;
}
