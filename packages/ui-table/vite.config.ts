import { defineConfig } from "vite-plus";
import { entryDeclarations } from "../../scripts/entry-declarations.mjs";

export default defineConfig({
  test: {
    // The specs expect en-US, whatever language the machine has.
    env: { LC_ALL: "en_US.UTF-8" },
    globalSetup: "src/__tests__/global-setup.ts",
    setupFiles: "../ui-core/test-counts.ts",
  },
  pack: {
    // `csv` is its own entry: the CSV writer imports nothing, so a server can
    // load `@atscript/ui-table/csv` without the table engine. `xlsx` too, and in a browser it is
    // loaded with the first export to Excel, as is `typed-sheet`. `grouping`: only a table with a
    // grouping loads it.
    entry: {
      index: "src/index.ts",
      csv: "src/export/csv.ts",
      xlsx: "src/export/xlsx.ts",
      "typed-sheet": "src/export/typed-sheet.ts",
      grouping: "src/grouping/index.ts",
      // No entry of the package: a file of its own, or every table would load `grouping` with it.
      "grouping-to-url": "src/grouping/grouping-to-url.ts",
    },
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
