import { formatIndexedLabelParts, isTriState, type TOptionalMode } from "@atscript/ui";
import { computed, ref, type ComputedRef, type Ref, type Unit } from "../reactivity";

/**
 * Whether focus is in an element: an emptied input of a technical optional field commits
 * `undefined`, and an unset field shows its placeholder ("Not set", a union's "Add") — so while
 * focus is in the input the editor stays, and the placeholder shows once focus leaves. The
 * stop lets go of the hold.
 */
export interface EditingHold extends Unit {
  editing: Ref<boolean>;
  /** The handlers for the element; they take native events. */
  onFocusin: () => void;
  onFocusout: (e: FocusEvent) => void;
}

/** `container`: the same for what swaps this editor for its own placeholder (a union). */
export function createEditingHold(container?: Ref<boolean>): EditingHold {
  const editing = ref(false);

  function set(value: boolean): void {
    editing.value = value;
    if (container) container.value = value;
  }

  return {
    editing,
    onFocusin: () => set(true),
    // Focus moving between two elements of the row keeps `editing`, and so does the window losing
    // focus: the browser then fires `focusout` with no `relatedTarget`, but the input stays the
    // document's active element (on a move to another element of the page it is `<body>`
    // during `focusout`).
    onFocusout: (e) => {
      const row = e.currentTarget as HTMLElement;
      set(row.contains(e.relatedTarget as Node | null) || row.contains(document.activeElement));
    },
    start: () => () => {
      if (editing.value) set(false);
    },
  };
}

/** What a field's shell reads: the props of its field (reactive ones are followed). */
export interface FieldShellProps {
  model?: { value: unknown };
  optional?: boolean;
  optionalMode?: TOptionalMode;
  disabled?: boolean;
  readonly?: boolean;
  label?: string;
  hint?: string;
  error?: string;
  isDirty?: boolean;
  arrayIndex?: number;
  onRemove?: () => void;
  inputId: string;
  errorId: string;
  statusId?: string;
  /** No header, description or placeholder: the control has its own. */
  chromeless?: boolean;
  /** No placeholder: the control itself shows that it is unset. */
  hideEmptyPlaceholder?: boolean;
  /** No unset ×: the control unsets the field itself. */
  hideOptionalClear?: boolean;
}

/** What the shell around a control shows. */
export interface FieldShell {
  labelParts: ComputedRef<ReturnType<typeof formatIndexedLabelParts>>;
  /** Not disabled and not read-only: the unset / remove ×, the placeholder and the variant switch work. */
  editable: ComputedRef<boolean>;
  /** The editor shows, not the "Not set" placeholder. */
  showEditor: ComputedRef<boolean>;
  /** The "Not set" placeholder takes the control's place. */
  showPlaceholder: ComputedRef<boolean>;
  showOptionalClear: ComputedRef<boolean>;
  showRemove: ComputedRef<boolean>;
  /** The dirty marker. */
  dirty: ComputedRef<boolean>;
  hint: ComputedRef<string | undefined>;
  statusId: ComputedRef<string>;
  placeholderDescribedBy: ComputedRef<string | undefined>;
}

/** `editing`: whether focus is in the control's row ({@link createEditingHold}). */
export function createFieldShell(props: FieldShellProps, editing: Ref<boolean>): FieldShell {
  // Treat both undefined and null as "unset" — DB-roundtripped null (SQL NULL) renders empty placeholder.
  const isSet = computed(() => props.model?.value != null);
  // The tri-state chrome ("Not set" placeholder, unset ×) is the technical mode's:
  // a business optional field renders like a required one.
  const triState = computed(() => isTriState(props));

  // An emptied input unsets a technical optional field (the default inputs commit `undefined`).
  // While focus is in the input row the field is "held": the input stays, the clear button stays,
  // and the dirty marker does not turn off (typing through the empty state would flicker it)
  // until focus leaves the row.
  const held = computed(() => triState.value && editing.value && !isSet.value);
  const showEditor = computed(() => !triState.value || isSet.value || held.value);
  let dirtyWithValue = false;
  const dirty = computed(() => {
    const isDirty = !!props.isDirty;
    if (!held.value) return (dirtyWithValue = isDirty);
    return isDirty || dirtyWithValue;
  });

  const editable = computed(() => !props.disabled && !props.readonly);
  const showOptionalClear = computed(
    () =>
      triState.value &&
      showEditor.value &&
      editable.value &&
      !props.chromeless &&
      !props.hideOptionalClear,
  );
  const showPlaceholder = computed(
    () => triState.value && !showEditor.value && !props.chromeless && !props.hideEmptyPlaceholder,
  );
  const statusId = computed(() => props.statusId || `${props.inputId}-status`);

  return {
    labelParts: computed(() => formatIndexedLabelParts(props.label, props.arrayIndex)),
    editable,
    showEditor,
    showPlaceholder,
    showOptionalClear,
    showRemove: computed(() => !!props.onRemove && editable.value),
    dirty,
    // The placeholder stands for the input: without one there is no hint (help for typing).
    hint: computed(() => (showPlaceholder.value ? undefined : props.hint)),
    statusId,
    placeholderDescribedBy: computed(
      () =>
        [props.error && props.errorId, dirty.value && statusId.value].filter(Boolean).join(" ") ||
        undefined,
    ),
  };
}
