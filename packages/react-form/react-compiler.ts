import { transformAsync } from "@babel/core";
import type { Plugin } from "vite-plus";

/** Compiles a package and its specs with the React Compiler, as an app may do with both. */
export const reactCompiler: Plugin = {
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
      plugins: [[import.meta.resolve("babel-plugin-react-compiler"), { panicThreshold }]],
    });
    return compiled && { code: compiled.code!, map: compiled.map };
  },
};
