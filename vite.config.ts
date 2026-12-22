import { defineConfig } from "vite-plus";

export default defineConfig({
  staged: {
    "*": "vp check --fix",
  },
  fmt: {
    ignorePatterns: ["**/*.as.d.ts", "**/atscript.d.ts", "**/dist/**"],
  },
  lint: {
    ignorePatterns: ["**/*.as", "**/*.as.d.ts", "**/atscript.d.ts", "**/dist/**"],
    categories: {
      correctness: "error",
      suspicious: "warn",
      perf: "warn",
      style: "off",
      pedantic: "off",
      restriction: "off",
      nursery: "off",
    },
    options: { typeAware: true, typeCheck: true },
    rules: {
      "no-unsafe-type-assertion": "off",
      "no-await-in-loop": "off",
      "no-new": "off",
      "no-unnecessary-type-assertion": "off",
      // its autofix turns `x !== false` into `x`, also where `x` may be absent
      "no-unnecessary-boolean-literal-compare": "off",
      "no-misused-spread": "off",
      "no-shadow": "off",
      "no-implied-eval": "off",
      "typescript/no-implied-eval": "off",
      // `void x.value` reads a ref so that a computed or an effect tracks it
      "no-meaningless-void-operator": "off",
      "no-underscore-dangle": "off",
    },
  },
});
