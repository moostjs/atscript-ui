import { loadAgain } from "./load-again";
import { ExportError } from "./table-export";

const load = loadAgain(
  () => import("./export-xlsx"),
  ({ startExcel }) => typeof startExcel === "function",
);

/** The writer of Excel files is a chunk of its own: only an app that writes one loads it. */
export async function loadExcel(): Promise<typeof import("./export-xlsx")> {
  try {
    return await load();
  } catch (cause) {
    throw new ExportError(
      "writerNotLoaded",
      "The code that writes Excel files could not be loaded. Is there a connection, or a new version of the app?",
      { cause },
    );
  }
}
