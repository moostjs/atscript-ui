import vue from "@vitejs/plugin-vue";
import atscript from "unplugin-atscript/vite";
import { defineConfig } from "vite-plus";
import { entryDeclarations } from "../../scripts/entry-declarations.mjs";
import { getEntries } from "../../scripts/gen-exports.mjs";

export default defineConfig({
  plugins: [vue() as never, atscript() as never],
  test: {
    // The specs expect en-US, whatever language the machine has.
    env: { LC_ALL: "en_US.UTF-8" },
    environment: "happy-dom",
    setupFiles: ["./test-setup.ts", "../ui-core/test-counts.ts"],
    globalSetup: "src/__tests__/global-setup.ts",
  },
  pack: {
    // `locale` is its own entry: other packages read the app's UI texts
    // without reaching the form components.
    entry: { ...getEntries(), locale: "src/locale.ts" },
    // Without the tests: their `.as` fixtures are no input of the declarations.
    tsconfig: "tsconfig.build.json",
    dts: { tsc: { vue: true, eager: true } },
    format: ["esm", "cjs"],
    inputOptions: entryDeclarations,
    plugins: [vue() as never],
    deps: {
      // Nothing from node_modules is inlined, code or declarations: an import of
      // a package missing from dependencies/peerDependencies fails the build.
      onlyBundle: [],
    },
  },
});
