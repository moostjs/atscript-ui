import { defineConfig } from "vite-plus";

export default defineConfig({
  pack: {
    // One entry per subpath: there is no root export.
    entry: { reactivity: "src/reactivity.ts", locale: "src/locale/index.ts" },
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
