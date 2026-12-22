import atscript from "unplugin-atscript/vite";
import { defineConfig } from "vite-plus";

export default defineConfig({
  plugins: [atscript()],
  test: {
    environment: "happy-dom",
    // Node >= 25 ships its own `localStorage` global (undefined without
    // `--localstorage-file`), which shadows happy-dom's — turn it off.
    execArgv: ["--no-experimental-webstorage"],
    globalSetup: "src/__tests__/global-setup.ts",
  },
  pack: {
    // One entry per subpath: there is no root export.
    entry: ["src/reactivity.ts", "src/locale.ts", "src/form.ts", "src/table.ts", "src/wf.ts"],
    // Without the tests: their `.as` fixtures are no input of the declarations.
    tsconfig: "tsconfig.build.json",
    // A module per source file, so that an app splits the table, form and workflow code over its chunks.
    unbundle: true,
    dts: true,
    // The declarations inline the few types used of `@atscript/moost-wf`. The CJS
    // ones, which nobody reads (`exports` names the ESM ones), would inline the
    // server packages behind it as well.
    format: { esm: {}, cjs: { dts: false } },
    deps: {
      // Nothing from node_modules is inlined, code or declarations: an import of
      // a package missing from dependencies/peerDependencies fails the build.
      // `vue` above all: a bundled copy would not track the app's refs.
      onlyBundle: [],
    },
  },
});
