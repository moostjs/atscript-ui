import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";

// Reads the build output: run the package build first (workspace tests read `dist/`).
it("comparing two values loads nothing of the diff of a form", () => {
  const dist = fileURLToPath(new URL("../../dist/form", import.meta.url));
  const loaded = new Set<string>();
  const visit = (file: string) => {
    if (loaded.has(file)) return;
    expect(existsSync(file), `${file} (run the build first)`).toBe(true);
    loaded.add(file);
    for (const [, from] of readFileSync(file, "utf8").matchAll(/^import .*from "(\..+)";$/gm)) {
      visit(path.join(path.dirname(file), from!));
    }
  };
  visit(path.join(dist, "deep-equal.mjs"));
  const names = [...loaded].map((file) => path.basename(file));
  expect(names).toContain("exact-number.mjs");
  expect(names).not.toContain("diff.mjs");
  expect(names).not.toContain("create-form-def.mjs");
});
