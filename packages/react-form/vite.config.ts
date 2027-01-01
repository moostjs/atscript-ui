import atscript from "unplugin-atscript/vite";
import { defineConfig } from "vite-plus";
import { entryDeclarations } from "../../scripts/entry-declarations.mjs";
import { getEntries } from "../../scripts/gen-exports.mjs";
import { reactCompiler } from "./react-compiler";

export default defineConfig({
  plugins: [atscript()],
  test: {
    // The specs expect en-US, whatever language the machine has.
    env: { LC_ALL: "en_US.UTF-8" },
    environment: "happy-dom",
    globalSetup: "src/__tests__/global-setup.ts",
    setupFiles: "../ui-core/test-counts.ts",
    projects: [
      { extends: true, test: { name: "plain" } },
      { extends: true, plugins: [reactCompiler], test: { name: "compiled" } },
    ],
  },
  pack: {
    entry: {
      ...getEntries(),
      internal: "src/internal.ts",
      locale: "src/locale.ts",
      reactivity: "src/reactivity.ts",
    },
    // Without the tests: their `.as` fixtures are no input of the declarations.
    tsconfig: "tsconfig.build.json",
    dts: true,
    format: ["esm", "cjs"],
    inputOptions: entryDeclarations,
    // Everything here is hooks and components: a server component may import it.
    banner: { js: '"use client";' },
    deps: {
      // Nothing from node_modules is inlined, code or declarations: an import of
      // a package missing from dependencies/peerDependencies fails the build.
      // `vue` above all: a bundled copy would not see the core's state.
      onlyBundle: [],
    },
  },
});
