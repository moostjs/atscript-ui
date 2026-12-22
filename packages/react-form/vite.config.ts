import { transformAsync } from "@babel/core";
import atscript from "unplugin-atscript/vite";
import { defineConfig, type Plugin } from "vite-plus";
import { getEntries } from "../../scripts/gen-exports.mjs";

/** Compiles this package and its specs with the React Compiler, as an app may do with both. */
const reactCompiler: Plugin = {
  name: "react-compiler",
  enforce: "pre",
  async transform(code, id) {
    if (!/\/src\/.*\.tsx?$/.test(id)) return undefined;
    // A spec may do what a component may not, to look inside: such a one stays as it is.
    const panicThreshold = id.includes("/__tests__/") ? "none" : "all_errors";
    const compiled = await transformAsync(code, {
      filename: id,
      babelrc: false,
      configFile: false,
      sourceMaps: true,
      parserOpts: { plugins: ["typescript", "jsx"] },
      plugins: [["babel-plugin-react-compiler", { panicThreshold }]],
    });
    return compiled && { code: compiled.code!, map: compiled.map };
  },
};

export default defineConfig({
  plugins: [atscript()],
  test: {
    environment: "happy-dom",
    globalSetup: "src/__tests__/global-setup.ts",
    projects: [
      { extends: true, test: { name: "plain" } },
      { extends: true, plugins: [reactCompiler], test: { name: "compiled" } },
    ],
  },
  pack: {
    entry: { ...getEntries(), locale: "src/locale.ts", reactivity: "src/reactivity.ts" },
    // Without the tests: their `.as` fixtures are no input of the declarations.
    tsconfig: "tsconfig.build.json",
    dts: true,
    format: ["esm", "cjs"],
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
