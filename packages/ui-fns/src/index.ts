import { setDefaultValidatorPlugins, setResolver } from "@atscript/ui";
import { DynamicFieldResolver } from "./runtime/dynamic-resolver";
import { uiFnsValidatorPlugin } from "./runtime/validator-plugin";

// ── Types ────────────────────────────────────────────────────
export type { TFnScope, TTableFnScope, TComputed, TFieldEvaluated } from "./runtime/types";

// ── Fn compiler ──────────────────────────────────────────────
export {
  compileFieldFn,
  compileTableFn,
  compileTopFn,
  compileValidatorFn,
} from "./runtime/fn-compiler";

// ── Dynamic resolver ─────────────────────────────────────────
export { DynamicFieldResolver } from "./runtime/dynamic-resolver";
export { buildFieldEntry } from "./runtime/dynamic-resolver";
export type { TBuildFieldEntryOpts } from "./runtime/dynamic-resolver";

// ── Validator plugin ─────────────────────────────────────────
export { uiFnsValidatorPlugin } from "./runtime/validator-plugin";
export type { TValidatorContext } from "./runtime/validator-plugin";

// ── Install ──────────────────────────────────────────────────

/**
 * Installs the dynamic field resolver into @atscript/ui.
 * Call this once at app startup to enable `@ui.form.fn.*` and `@ui.table.fn.*` annotation resolution
 * and `@ui.form.validate` custom validator strings.
 *
 * ```ts
 * import { installDynamicResolver } from '@atscript/ui-fns'
 * installDynamicResolver()
 * ```
 */
export function installDynamicResolver(): void {
  setResolver(new DynamicFieldResolver());
  setDefaultValidatorPlugins([uiFnsValidatorPlugin()]);
}
