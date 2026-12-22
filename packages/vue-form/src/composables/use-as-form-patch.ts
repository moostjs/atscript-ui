import { inject } from "vue";
import type { AsFormPatchHandle } from "@atscript/ui-core/form";
import { FORM_PATCH_KEY } from "./internal-keys";

export type { AsFormPatchHandle, RebaseOntoResult } from "@atscript/ui-core/form";

const NOT_TRACKING_MSG =
  "useAsFormPatch(): change tracking is not enabled on this form. Pass `track-changes` " +
  "to <AsForm> (or `trackChanges: true` to useAsForm).";

/**
 * Reactive read-only access to the form's change-tracking handle from any
 * descendant of an `<AsForm track-changes>`. Mirrors the `useAsData` /
 * `useAsPath` injector pattern.
 *
 * THROWS when called outside a form, or inside a form that did not enable
 * `track-changes` — fail loud rather than silently report "not dirty".
 *
 * @example
 * ```vue
 * <script setup lang="ts">
 * import { useAsFormPatch } from "@atscript/vue-form";
 * const { isDirty, getPatch } = useAsFormPatch();
 * </script>
 * <template>
 *   <button :disabled="!isDirty" @click="save(getPatch())">Save</button>
 * </template>
 * ```
 */
export function useAsFormPatch(): AsFormPatchHandle {
  const handle = inject(FORM_PATCH_KEY, undefined);
  if (!handle) throw new Error(NOT_TRACKING_MSG);
  return handle;
}
