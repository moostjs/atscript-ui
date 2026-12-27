import type { ComponentResolverObject } from "unplugin-vue-components";

import { componentPackages, primaryComponents } from "./generated/component-classes";
import { kebabize } from "./kebab";

const PKG_TO_NPM = {
  form: "@atscript/vue-form",
  table: "@atscript/vue-table",
  wf: "@atscript/vue-wf",
  aooth: "@atscript/vue-aooth",
} as const;

const AS_TAG = /^As[A-Z]/;

/**
 * For `unplugin-vue-components`: imports the components an app writes in its templates.
 * - forms: `<AsForm>`, `<AsField>`, `<AsFieldScope>`, `<AsIterator>`, `<AsCollapsible>`
 * - tables: `<AsTableRoot>`, `<AsTable>`, `<AsWindowTable>`, `<AsAnalyticalTable>`, `<AsKpis>`,
 *   `<AsChart>`, `<AsFilters>`, `<AsTableActions>`, `<AsPresetPicker>`, `<AsExportButton>`,
 *   `<AsQuickView>`, `<AsFacts>`, `<AsStatusBadge>`
 * - workflows: `<AsWfForm>`
 * - accounts: `<AsConsentArray>`, `<AsCopy>`, `<AsPasskey>`, `<AsPasswordRules>`, `<AsQrCode>`,
 *   `<AsSsoProviders>`
 *
 * The defaults that can be swapped (`AsInput`, `AsFilterDialog`, …) and the composables are
 * imported by hand.
 */
export function AsResolver(): ComponentResolverObject {
  return {
    type: "component",
    resolve(name) {
      if (!AS_TAG.test(name)) return;
      const kebab = kebabize(name);
      if (!primaryComponents.has(kebab)) return;
      const pkg = componentPackages[kebab];
      if (!pkg) return;
      return { name: "default", from: `${PKG_TO_NPM[pkg]}/${kebab}` };
    },
  };
}
