import { ExportError } from "./table-export";

type Excel = typeof import("./export-xlsx");

/** Where the code is asked for after it failed to load. */
let nextAddress: string | undefined;
let tries = 0;

/**
 * The writer of Excel files is a chunk of its own: only an app that writes one loads it.
 *
 * A browser keeps a module that failed to load: the same import fails again without a request. So
 * the next call asks for it with another query. Safari does not tell the address; there the page
 * has to be loaded anew.
 */
export async function loadExcel(): Promise<Excel> {
  try {
    return await (nextAddress === undefined
      ? import("./export-xlsx")
      : (import(/* webpackIgnore: true */ /* @vite-ignore */ nextAddress) as Promise<Excel>));
  } catch (cause) {
    nextAddress = addressAfter(cause, ++tries);
    throw new ExportError(
      "writerNotLoaded",
      "The code that writes Excel files could not be loaded. Is there a connection, or a new version of the app?",
      { cause },
    );
  }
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
