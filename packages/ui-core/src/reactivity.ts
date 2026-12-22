/**
 * The one file through which the core reaches Vue: a ref of a second copy of
 * Vue's reactivity would never update an app's views, so everything comes from
 * the app's own `vue`. Context (`inject` / `provide`) and component lifecycle
 * stay in the framework packages.
 */
export { computed, isProxy, isRef, reactive, ref, shallowRef, toRaw, watch } from "vue";
export type { ComputedRef, Ref, ShallowRef } from "vue";

/**
 * A piece of state with side effects. Creating it neither subscribes nor
 * writes; `start()` does both and returns the function that stops it. It can be
 * started again after that.
 */
export interface Unit {
  start(): () => void;
}
