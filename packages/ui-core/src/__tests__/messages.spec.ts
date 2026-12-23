import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";

// The core serves every framework: a message that names one of its packages sends the reader of
// another to the wrong place.
it.each(["ui-core", "ui-table", "ui"])("no message of %s names a framework's package", (name) => {
  const src = join(dirname(fileURLToPath(import.meta.url)), "../../..", name, "src");
  const files = readdirSync(src, { recursive: true, encoding: "utf8" }).filter((file) =>
    /(?<!\.spec|\.d)\.ts$/.test(file),
  );
  expect(files.length).toBeGreaterThan(10);
  const named = files.filter((file) =>
    /["'`]\[(vue|react)-/.test(readFileSync(join(src, file), "utf8")),
  );
  expect(named).toEqual([]);
});
