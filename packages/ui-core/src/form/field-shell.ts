import { formatIndexedLabelParts, isTriState, type TOptionalMode } from "@atscript/ui";
import { computed, ref, type ComputedRef, type Ref, type Unit } from "../reactivity";
import { afterPress } from "./press";

/** What {@link staysWithin} reads of a `focusout` event. */
export type FocusLeave = Pick<FocusEvent, "currentTarget" | "relatedTarget">;

/**
 * Whether the focus stays in the element that handles its `focusout`: it moves between two
 * elements inside, or the window loses it. The browser then names no `relatedTarget`, but the
 * input stays the document's active element (on a move to another element of the page it is
 * `<body>` during `focusout`).
 */
export function staysWithin({ currentTarget, relatedTarget }: FocusLeave): boolean {
  const element = currentTarget as HTMLElement;
  return element.contains(relatedTarget as Node | null) || element.contains(document.activeElement);
}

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
  onFocusout: (e: FocusLeave) => void;
}

/** `container`: the same for what swaps this editor for its own placeholder (a union). */
export function createEditingHold(container?: Ref<boolean>): EditingHold {
  const editing = ref(false);
  let focused = false;

  function set(value: boolean): void {
    focused = value;
    editing.value = value;
    if (container) container.value = value;
  }

  return {
    editing,
    onFocusin: () => set(true),
    onFocusout: (e) => {
      focused = staysWithin(e);
      // The placeholder would move the button the user is pressing. The focus may be back by then.
      afterPress(() => set(focused));
    },
    start: () => () => {
      if (editing.value) set(false);
    },
  };
}

/** {@link EditingHold} of a field whose control tells only what is typed, and when it is left. */
export interface TypingHold extends Unit {
  editing: Ref<boolean>;
  /** After a write of the control. */
  onEdit: () => void;
  onLeave: () => void;
}

/** `container`: as for {@link createEditingHold}. */
export function createTypingHold(container?: Ref<boolean>): TypingHold {
  const editing = ref(false);
  function set(value: boolean): void {
    if (editing.value === value) return;
    editing.value = value;
    if (container) container.value = value;
  }
  return {
    editing,
    // A write of a button, such as a "×", has no input to keep.
    onEdit: () => set(isInInput()),
    // The placeholder would move the button the user is pressing.
    onLeave: () => afterPress(() => set(false)),
    start: () => () => set(false),
  };
}

/** Whether the focus is in an input, also in one of a custom element. */
function isInInput(): boolean {
  let element = document.activeElement;
  while (element?.shadowRoot?.activeElement) element = element.shadowRoot.activeElement;
  return !!element?.matches("input, select, textarea, [contenteditable]");
}

/** What a field's shell reads: the props of its field (reactive ones are followed). */
export interface FieldShellProps {
  model?: { value: unknown };
  optional?: boolean;
  optionalMode?: TOptionalMode;
  /** The field was switched on and has no value yet: its empty input shows. */
  switchedOn?: boolean;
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
export interface FieldShellView {
  /** Not disabled and not read-only: the unset / remove ×, the placeholder and the variant switch work. */
  editable: boolean;
  /**
   * An emptied input unsets a technical optional field (the default inputs commit `undefined`).
   * While focus is in the input row the field is "held": the input stays, the clear button stays,
   * and the dirty marker does not turn off (typing through the empty state would flicker it)
   * until focus leaves the row.
   */
  held: boolean;
  /** The editor shows, not the "Not set" placeholder. */
  showEditor: boolean;
  /** The "Not set" placeholder takes the control's place. */
  showPlaceholder: boolean;
  showOptionalClear: boolean;
  showRemove: boolean;
  /** The dirty marker. */
  dirty: boolean;
  hint: string | undefined;
  statusId: string;
  placeholderDescribedBy: string | undefined;
}

/** What {@link fieldShellView} goes by, besides the props. */
export interface FieldShellState {
  /** The field holds a value: neither `undefined` nor `null` (SQL's NULL, read from a database). */
  isSet: boolean;
  /** Focus is in the control's row ({@link createEditingHold}). */
  editing: boolean;
  /** The dirty marker as it was before the field was held. */
  dirtyBefore: boolean;
}

export type FieldShell = {
  [K in keyof FieldShellView]: ComputedRef<FieldShellView[K]>;
} & { labelParts: ComputedRef<ReturnType<typeof formatIndexedLabelParts>> };

export function fieldShellView(props: FieldShellProps, state: FieldShellState): FieldShellView {
  const { isSet, editing, dirtyBefore } = state;
  // The tri-state chrome ("Not set" placeholder, unset ×) is the technical mode's:
  // a business optional field renders like a required one.
  const triState = isTriState(props);
  const held = triState && editing && !isSet;
  const showEditor = !triState || isSet || held || !!props.switchedOn;
  const editable = !props.disabled && !props.readonly;
  const showPlaceholder = !showEditor && !props.chromeless && !props.hideEmptyPlaceholder;
  const dirty = !!props.isDirty || (held && dirtyBefore);
  const statusId = props.statusId || `${props.inputId}-status`;
  return {
    editable,
    held,
    showEditor,
    showPlaceholder,
    showOptionalClear:
      triState && showEditor && editable && !props.chromeless && !props.hideOptionalClear,
    showRemove: !!props.onRemove && editable,
    dirty,
    // The placeholder stands for the input: without one there is no hint (help for typing).
    hint: showPlaceholder ? undefined : props.hint,
    statusId,
    placeholderDescribedBy:
      [props.error && props.errorId, dirty && statusId].filter(Boolean).join(" ") || undefined,
  };
}

/** {@link fieldShellView} of reactive props; `editing`: see {@link FieldShellState}. */
export function createFieldShell(props: FieldShellProps, editing: Ref<boolean>): FieldShell {
  const isSet = computed(() => props.model?.value != null);
  let dirtyBefore = false;
  const view = computed(() => {
    const now = fieldShellView(props, {
      isSet: isSet.value,
      editing: editing.value,
      dirtyBefore,
    });
    if (!now.held) dirtyBefore = now.dirty;
    return now;
  });
  const part = <K extends keyof FieldShellView>(key: K) => computed(() => view.value[key]);
  return {
    labelParts: computed(() => formatIndexedLabelParts(props.label, props.arrayIndex)),
    editable: part("editable"),
    held: part("held"),
    showEditor: part("showEditor"),
    showPlaceholder: part("showPlaceholder"),
    showOptionalClear: part("showOptionalClear"),
    showRemove: part("showRemove"),
    dirty: part("dirty"),
    hint: part("hint"),
    statusId: part("statusId"),
    placeholderDescribedBy: part("placeholderDescribedBy"),
  };
}
