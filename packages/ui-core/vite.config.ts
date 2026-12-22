import atscript from "unplugin-atscript/vite";
import { defineConfig } from "vite-plus";

export default defineConfig({
  plugins: [atscript()],
  test: {
    environment: "happy-dom",
    globalSetup: "src/__tests__/global-setup.ts",
  },
  pack: {
    // One entry per subpath: there is no root export.
    entry: ["src/reactivity.ts", "src/locale.ts", "src/form.ts"],
    // One output module per source module: an app's bundler then pulls only
    // the modules an import reaches (and splits them across chunks).
    unbundle: true,
    // Without the tests: their `.as` fixtures are no input of the declarations.
    tsconfig: "tsconfig.build.json",
    dts: true,
    format: ["esm", "cjs"],
    deps: {
      // Nothing from node_modules is inlined, code or declarations: an import of
      // a package missing from dependencies/peerDependencies fails the build.
      // `vue` above all: a bundled copy would not track the app's refs.
      onlyBundle: [],
    },
  },
});
