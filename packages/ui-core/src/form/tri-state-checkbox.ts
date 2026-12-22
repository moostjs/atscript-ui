import { computed, ref, watchEffect, type ComputedRef, type Ref, type Unit } from "../reactivity";

/**
 * Options for `useAsTriStateCheckbox`.
 *
 * Consolidates the "checked / unchecked / indeterminate" mechanics for
 * boolean fields whose model can be `undefined` (optional booleans, or
 * checkboxes that round-trip from a SQL NULL). HTML5's `indeterminate`
 * is a property on the DOM element — not a reflectable attribute — so
 * it is written to the element.
 */
export interface UseAsTriStateCheckboxOptions {
  /**
   * Reactive getter for the current model value. `undefined` renders the
   * indeterminate look; `true` / `false` render checked / unchecked.
   */
  modelValue: () => boolean | undefined;
  /**
   * Called when the user toggles the checkbox. Receives the new value as
   * read off the input's `checked` property after the click.
   */
  onCommit: (value: boolean) => void;
}

export interface UseAsTriStateCheckboxReturn {
  /**
   * Bind to `<input type="checkbox" :checked>`. Equivalent to
   * `modelValue() === true`.
   */
  checked: ComputedRef<boolean>;
  /**
   * `true` when the model is `undefined` — render the indeterminate
   * look (the DOM property is written too).
   */
  indeterminate: ComputedRef<boolean>;
  /**
   * Template ref for the `<input>` element, whose `indeterminate` property
   * follows the model.
   */
  inputRef: Ref<HTMLInputElement | null>;
  /** Bind to `@change`. Reads `e.target.checked` and forwards to `onCommit`. */
  onChange: (e: Event) => void;
}

/** The state of a tri-state checkbox; while started, it writes the element's `indeterminate`. */
export interface TriStateCheckbox extends UseAsTriStateCheckboxReturn, Unit {}

/**
 * The visible state is derived from the model: `true` checked, `false`
 * unchecked, `undefined` indeterminate. A click commits a boolean — never
 * `undefined`: browsers do not emit a "tri-state click".
 */
export function createTriStateCheckbox(options: UseAsTriStateCheckboxOptions): TriStateCheckbox {
  const inputRef = ref<HTMLInputElement | null>(null);

  const checked = computed(() => options.modelValue() === true);
  const indeterminate = computed(() => options.modelValue() === undefined);

  // `flush: 'post'` so the input element is mounted before we touch it.
  const start = () =>
    watchEffect(
      () => {
        if (inputRef.value) inputRef.value.indeterminate = indeterminate.value;
      },
      { flush: "post" },
    );

  function onChange(e: Event): void {
    options.onCommit((e.target as HTMLInputElement).checked);
  }

  return { checked, indeterminate, inputRef, onChange, start };
}
