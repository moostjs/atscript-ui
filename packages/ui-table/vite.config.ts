import { defineConfig } from "vite-plus";

export default defineConfig({
  test: {
    globalSetup: "src/__tests__/global-setup.ts",
  },
  pack: {
    // `csv` is its own entry: the CSV writer imports nothing, so a server can
    // load `@atscript/ui-table/csv` without the table engine. `grouping` too: only a table with a
    // grouping loads it.
    entry: {
      index: "src/index.ts",
      csv: "src/export/csv.ts",
      grouping: "src/grouping/index.ts",
      // No entry of the package: a file of its own, or every table would load `grouping` with it.
      "grouping-to-url": "src/grouping/grouping-to-url.ts",
    },
    dts: true,
    format: ["esm", "cjs"],
    deps: {
      // Nothing from node_modules is inlined, code or declarations: an import of
      // a package missing from dependencies/peerDependencies fails the build.
      onlyBundle: [],
    },
  },
});
