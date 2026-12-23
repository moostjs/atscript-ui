// @vitest-environment node
import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { build } from "esbuild";
import { expect, it } from "vitest";

// WHY: `qrcode` is optional, but importing any component of the package from its index broke the
// build of an app without it (esbuild, webpack).
it("an app without `qrcode` builds", async () => {
  const contents = readFileSync(new URL("../load-qr-code.ts", import.meta.url), "utf8");
  const { errors } = await build({
    stdin: { contents, loader: "ts", resolveDir: tmpdir() },
    bundle: true,
    format: "esm",
    write: false,
    logLevel: "silent",
  });
  expect(errors).toEqual([]);
});
