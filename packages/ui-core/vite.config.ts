import atscript from "unplugin-atscript/vite";
import { defineConfig } from "vite-plus";
import { entryDeclarations } from "../../scripts/entry-declarations.mjs";

export default defineConfig({
  plugins: [atscript()],
  test: {
    // The specs expect en-US, whatever language the machine has.
    env: { LC_ALL: "en_US.UTF-8" },
    environment: "happy-dom",
    // Node >= 25 ships its own `localStorage` global (undefined without
    // `--localstorage-file`), which shadows happy-dom's — turn it off.
    execArgv: ["--no-experimental-webstorage"],
    globalSetup: "src/__tests__/global-setup.ts",
    setupFiles: "./test-counts.ts",
  },
  pack: {
    // One entry per subpath: there is no root export.
    entry: [
      "src/reactivity.ts",
      "src/locale.ts",
      "src/form.ts",
      "src/table.ts",
      "src/wf.ts",
      "src/aooth.ts",
    ],
    // A module per source file, so that an app loads only what its first page uses.
    unbundle: true,
    // Without the tests: their `.as` fixtures are no input of the declarations.
    tsconfig: "tsconfig.build.json",
    dts: true,
    format: ["esm", "cjs"],
    inputOptions: entryDeclarations,
    deps: {
      // Nothing from node_modules is inlined, code or declarations: an import of
      // a package missing from dependencies/peerDependencies fails the build.
      // `vue` above all: a bundled copy would not track the app's refs.
      onlyBundle: [],
    },
  },
});
