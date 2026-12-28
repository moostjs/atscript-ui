import { defineConfig } from "vite-plus";
import { entryDeclarations } from "../../scripts/entry-declarations.mjs";

export default defineConfig({
  test: {
    globalSetup: "src/__tests__/global-setup.ts",
  },
  pack: {
    entry: ["src/index.ts", "src/plugin.ts"],
    dts: true,
    format: ["esm", "cjs"],
    inputOptions: entryDeclarations,
    deps: {
      // Nothing from node_modules is inlined, code or declarations: an import of
      // a package missing from dependencies/peerDependencies fails the build.
      onlyBundle: [],
    },
  },
});
