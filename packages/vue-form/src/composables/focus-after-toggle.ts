import { nextTick, onMounted, onUnmounted, ref, watch, type Ref } from "vue";

// Excludes checkbox/radio/buttons/<summary>: those should be reached via Tab, not auto-focused.
const FOCUSABLE_SELECTOR = [
  "input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
].join(",");

/** Run an action, then focus the first focusable input descendant of `scope`. */
export async function focusFirstAfter(
  action: () => void,
  scope: () => HTMLElement | null | undefined,
  ticks = 1,
): Promise<void> {
  action();
  for (let i = 0; i < ticks; i++) await nextTick();
  const root = scope();
  if (!root) return;
  const target = root.querySelector<HTMLElement>(FOCUSABLE_SELECTOR);
  target?.focus();
}

/**
 * Run an action, then focus the first focusable input that wasn't present
 * before the action. Used by array Add buttons so the user lands on the
 * just-added row's first input regardless of how many items already exist.
 * Falls back to first focusable when nothing existed before (the typical
 * "enable optional + add first item" flow).
 */
export async function focusNewFocusableAfter(
  action: () => void,
  scope: () => HTMLElement | null | undefined,
  ticks = 1,
): Promise<void> {
  const before = scope();
  const known = before ? new Set(before.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)) : null;
  action();
  for (let i = 0; i < ticks; i++) await nextTick();
  const after = scope();
  if (!after) return;
  const all = after.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR);
  for (const el of all) {
    if (!known || !known.has(el)) {
      el.focus();
      return;
    }
  }
}

// A reset or a busy round-trip hands focus back to the first field control of
// any kind the user can edit — unlike the toggle helpers above, a checkbox or
// radio counts. Buttons, <summary> and read-only inputs do not. Disabled
// controls match: `focusFirstTaking` skips whatever refuses focus.
const FIELD_CONTROL_SELECTOR = [
  "input:not([type=hidden]):not([type=button]):not([type=submit]):not([type=reset]):not([type=image]):not([readonly])",
  "select",
  "textarea:not([readonly])",
].join(",");

/** Focus the first of `controls` that takes it (`tabindex="-1"` skipped); `true` once one did. */
function focusFirstTaking(controls: Iterable<HTMLElement>, taken: () => boolean): boolean {
  for (const el of controls) {
    if (el.tabIndex < 0) continue;
    el.focus(); // a disabled or hidden control refuses it: try the next one
    if (taken()) return true;
  }
  return false;
}

/** The element of `el` that has focus, looked up in the shadow root when `el` renders inside one. */
function focusedIn(el: HTMLElement): Element | undefined {
  const active = (el.getRootNode() as Document | ShadowRoot).activeElement;
  return active && el.contains(active) ? active : undefined;
}

/**
 * No element outside `el` holds focus: it is on `<body>`, nowhere, or on an
 * element around `el` (a dialog's focus trap).
 */
function focusFree(el: HTMLElement): boolean {
  const doc = el.ownerDocument;
  const active = doc.activeElement;
  return !active || active === doc.body || active.contains(el);
}

/**
 * Run a form reset that remounts the field tree inside `root`. When the reset
 * removed or disabled the focused element of `root` and nothing else took
 * focus, focus the first field control it created that takes focus
 * (read-only and `tabindex="-1"` skipped). Focus anywhere else is left alone. Backs
 * `<AsForm>`'s reset and revert; not exported from the package.
 */
export async function resetKeepingFocus(
  reset: () => Promise<void>,
  root: HTMLElement | null | undefined,
): Promise<void> {
  if (!root) return reset();
  const focused = focusedIn(root);
  if (!focused) return reset();
  // The shadow root when the form renders inside one.
  const scope = root.getRootNode() as Document | ShadowRoot;
  const known = new Set(root.querySelectorAll(FIELD_CONTROL_SELECTOR));
  await reset();
  await nextTick(); // the render the reset caused, e.g. a Reset button disabled once clean
  if (focused.isConnected && !focused.matches(":disabled")) return;
  // A just-disabled element stays active until the next frame (Chromium).
  const doc = root.ownerDocument;
  const focusTaken = () => doc.activeElement !== doc.body && scope.activeElement !== focused;
  if (focusTaken()) return;
  const created = [...root.querySelectorAll<HTMLElement>(FIELD_CONTROL_SELECTOR)].filter(
    (el) => !known.has(el),
  );
  focusFirstTaking(created, focusTaken);
}

/**
 * Keep keyboard focus in `root` across a busy phase that makes it `inert` or
 * disables its controls (focus drops to `<body>`). Focus is free when it is on
 * `<body>`, nowhere, or on an element around `root` such as a dialog's focus
 * trap. The element of `root` that has focus as `busy()` turns true — or, when
 * focus is free then, the element of `root` focused last (a mouse click in
 * Safari does not focus the button it lands on) — gets focus back once `busy()`
 * is false and focus is free, else the first field control that takes it, an
 * `aria-invalid="true"` one first. Call it in a component's setup.
 */
export function useAsBusyFocus(
  root: () => HTMLElement | null | undefined,
  busy: () => boolean | undefined,
): void {
  // The element of `root` focused last, kept while focus is free and
  // forgotten once an element outside `root` takes focus.
  let last: Element | undefined;
  const track = () => {
    const el = root();
    if (el) last = focusedIn(el) ?? (focusFree(el) ? last : undefined);
  };
  onMounted(() => document.addEventListener("focusin", track, true));
  onUnmounted(() => document.removeEventListener("focusin", track, true));
  let held: Element | undefined;
  watch(busy, async (isBusy) => {
    if (isBusy) {
      const el = root();
      held = el
        ? (focusedIn(el) ?? (last && el.contains(last) && focusFree(el) ? last : undefined))
        : undefined;
      return;
    }
    const focused = held;
    held = undefined;
    if (!focused) return;
    await nextTick(); // `inert` lifted, errors rendered, a new step mounted
    const now = root();
    if (!now?.isConnected || busy()) return;
    const taken = () => !focusFree(now);
    if (taken()) return;
    if (now.contains(focused)) {
      (focused as HTMLElement).focus();
      if (taken()) return;
    }
    const controls = [...now.querySelectorAll<HTMLElement>(FIELD_CONTROL_SELECTOR)];
    const invalid = controls.filter((el) => el.getAttribute("aria-invalid") === "true");
    focusFirstTaking([...invalid, ...controls], taken);
  });
}

/** Sugar over `focusFirstAfter` scoped to a template ref. */
export function useAsFocusFirstAfter(onToggleOptional?: (enabled: boolean) => void): {
  rootRef: Ref<HTMLElement | null>;
  runAndFocus: (action: () => void, ticks?: number) => void;
  runAndFocusNew: (action: () => void, ticks?: number) => void;
  enableOptional: () => void;
} {
  const rootRef = ref<HTMLElement | null>(null);
  const runAndFocus = (action: () => void, ticks = 1): void => {
    void focusFirstAfter(action, () => rootRef.value, ticks);
  };
  const runAndFocusNew = (action: () => void, ticks = 1): void => {
    void focusNewFocusableAfter(action, () => rootRef.value, ticks);
  };
  return {
    rootRef,
    runAndFocus,
    runAndFocusNew,
    enableOptional: () => runAndFocus(() => onToggleOptional?.(true)),
  };
}
