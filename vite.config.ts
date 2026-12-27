import reactHooks from "eslint-plugin-react-hooks";
import { defineConfig } from "vite-plus";

export default defineConfig({
  staged: {
    "*": "vp check --fix",
  },
  fmt: {
    ignorePatterns: ["**/*.as.d.ts", "**/atscript.d.ts", "**/dist/**"],
  },
  lint: {
    // `check-packed.mjs` checks the types of the app in `packed-app`, where its packages are, and
    // `check-examples.mjs` those of `v-models.ts`, as an app has them.
    ignorePatterns: [
      "**/*.as",
      "**/*.as.d.ts",
      "**/atscript.d.ts",
      "**/dist/**",
      "scripts/packed-app/**",
      "docs/scripts/v-models.ts",
    ],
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
    overrides: [
      {
        // The core takes everything it uses from Vue through `reactivity.ts`.
        files: ["packages/ui-core/src/**/*.ts"],
        excludeFiles: ["packages/ui-core/src/reactivity.ts", "**/*.spec.ts"],
        rules: {
          "no-restricted-imports": [
            "error",
            {
              patterns: [
                { group: ["vue", "vue/*", "@vue/*"], message: "Import from `reactivity.ts`." },
              ],
            },
          ],
        },
      },
      {
        // Context and component lifecycle stay in the framework packages.
        files: ["packages/ui-core/src/reactivity.ts"],
        rules: {
          "no-restricted-imports": [
            "error",
            {
              patterns: [
                {
                  group: ["vue"],
                  importNamePattern:
                    "^(inject|provide|hasInjectionContext|getCurrentInstance|ssrContextKey|use[A-Z].*|on(Before|Mounted|Updated|Unmounted|Activated|Deactivated|ErrorCaptured|ServerPrefetch|Render).*)$",
                  message: "Context and component lifecycle stay in the framework packages.",
                },
              ],
            },
          ],
        },
      },
      {
        // The rules of React, those of its compiler among them.
        files: ["packages/react-*/**/*.{ts,tsx}"],
        jsPlugins: [{ name: "react-hooks-js", specifier: "eslint-plugin-react-hooks" }],
        rules: Object.fromEntries(
          Object.keys(reactHooks.configs.recommended.rules).map((rule) => [
            rule.replace("react-hooks/", "react-hooks-js/"),
            "error",
          ]),
        ),
      },
      {
        // A spec has its components next to what they test.
        files: ["packages/react-*/**/*.spec.tsx"],
        rules: { "unicorn/consistent-function-scoping": "off" },
      },
      {
        // What our components can do, an app's own can: they use the same hooks.
        files: ["packages/react-*/src/components/**/*.tsx"],
        excludeFiles: [
          "packages/react-form/src/components/as-form-root.tsx",
          "packages/react-form/src/components/as-field-scope.tsx",
          "packages/react-wf/src/components/as-wf-root.tsx",
          "packages/react-table/src/components/as-table-root.tsx",
          "packages/react-table/src/components/internal/table-body.tsx",
        ],
        rules: {
          "typescript/no-restricted-imports": [
            "error",
            {
              patterns: [
                {
                  group: ["**/hooks/*"],
                  message: "Import from `hooks`, which has the public ones alone.",
                },
              ],
            },
          ],
        },
      },
    ],
  },
});
