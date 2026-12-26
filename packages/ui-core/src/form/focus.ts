import { nextTick, type Unit, type WatchOptions } from "../reactivity";
import { createWatcher } from "../units";

// The menu of a union's variants is the control of a variant with one fixed value, which has no
// input: only then it has the `id` of one.
const FIXED_VALUE_SELECTOR = ".as-variant-trigger[id]:not([disabled])";

// Excludes checkbox/radio/buttons/<summary>: those should be reached via Tab, not auto-focused.
const FOCUSABLE_SELECTOR = [
  "input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  FIXED_VALUE_SELECTOR,
].join(",");

/** Run an action, then focus the first focusable input descendant of `scope`. */
export async function focusFirstAfter(
  action: () => void,
  scope: () => HTMLElement | null | undefined,
  ticks = 1,
): Promise<void> {
  ignoreEnterUntilReleased();
  action();
  for (let i = 0; i < ticks; i++) await nextTick();
  const root = scope();
  if (!root) return;
  focusFirstShown(root.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
}

/** Focuses the first of `inputs` that takes it: one of a hidden field does not. */
function focusFirstShown(inputs: Iterable<HTMLElement>): void {
  focusFirstTaking([...inputs].filter(isShown), (el) => focusedIn(el) === el);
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
  ignoreEnterUntilReleased();
  const before = scope();
  const known = before ? new Set(before.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)) : null;
  action();
  for (let i = 0; i < ticks; i++) await nextTick();
  const after = scope();
  if (!after) return;
  const all = [...after.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)];
  focusFirstShown(all.filter((el) => !known?.has(el)));
}

// A reset or a busy round-trip hands focus back to the first field control of
// any kind the user can edit — unlike the toggle helpers above, a checkbox or
// radio counts. Buttons, <summary> and read-only inputs do not. Disabled
// controls match: `focusFirstTaking` skips whatever refuses focus.
const FIELD_CONTROL_SELECTOR = [
  "input:not([type=hidden]):not([type=button]):not([type=submit]):not([type=reset]):not([type=image]):not([readonly])",
  "select",
  "textarea:not([readonly])",
  FIXED_VALUE_SELECTOR,
].join(",");

/** Focus the first of `controls` that takes it (`tabindex="-1"` skipped); `true` once one did. */
function focusFirstTaking(
  controls: Iterable<HTMLElement>,
  taken: (el: HTMLElement) => boolean,
): boolean {
  ignoreEnterUntilReleased();
  for (const el of controls) {
    if (el.tabIndex < 0) continue;
    el.focus(); // a disabled or hidden control refuses it: try the next one
    if (taken(el)) return true;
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
 * (read-only and `tabindex="-1"` skipped). Focus anywhere else is left alone.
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

type MaybeElement = HTMLElement | null | undefined;

/**
 * Runs `remove`. When that took the focused element out of the page and nothing else took focus,
 * calls `refocus` with the element there is now (`after`) and the check whether one has focus
 * again.
 */
async function refocusAfter(
  remove: () => void,
  before: MaybeElement,
  after: () => MaybeElement,
  refocus: (now: HTMLElement, taken: () => boolean) => void,
): Promise<void> {
  const root = before?.getRootNode() as Document | ShadowRoot | undefined;
  const focused = root?.activeElement;
  remove();
  await nextTick();
  const now = after();
  if (focused && !focused.isConnected && now && focusFree(now)) {
    // `focusFree` counts `now` itself as around it.
    refocus(now, () => (root ?? now.ownerDocument).activeElement === now || !focusFree(now));
  }
}

/** What stands in the page where `element` stood, once a render has replaced it. */
export function replacementOf(element: Element | null | undefined): () => HTMLElement | null {
  const before = element?.previousElementSibling;
  const parent = element?.parentElement;
  return () => {
    const now = element?.isConnected
      ? element
      : before
        ? before.nextElementSibling
        : parent?.firstElementChild;
    return (now ?? null) as HTMLElement | null;
  };
}

/**
 * For a menu that stands in what it replaces, as the one that switches a union to another variant:
 * runs `change`, then focuses the first input of what stands there now. Without one, or when
 * `change` replaced nothing, the button of the menu there gets the focus (`button`, a selector).
 */
export async function focusReplacementAfter(
  change: () => void,
  menu: MaybeElement,
  button: string,
  ticks = 1,
): Promise<void> {
  /** The elements around the menu, the outermost first. */
  const around: { element: HTMLElement; now: () => HTMLElement | null }[] = [];
  for (let element = menu; element; element = element.parentElement) {
    around.unshift({ element, now: replacementOf(element) });
  }
  const place = () => around.find(({ element }) => !element.isConnected)?.now() ?? menu;
  await focusNewFocusableAfter(change, place, ticks);
  const now = place();
  if (now && focusFree(now)) focusQuietly(now.querySelector<HTMLElement>(button));
}

/** In the order they take the focus; a `[role=button]` is the "Not set" of an input. */
const PLACES = ["summary", "[role=button]", FIELD_CONTROL_SELECTOR, "button"];

/**
 * Runs `clear`, which empties or unsets the value of `field` (its element). When that removed the
 * focused element and nothing else took focus, it goes to `button()`, else to the header of the
 * section, else, where the field shows that it is not set, to what sets it again.
 */
export function clearKeepingFocus(
  clear: () => void,
  field: MaybeElement,
  button?: () => MaybeElement,
): Promise<void> {
  return refocusAfter(clear, field, replacementOf(field), (now, taken) => {
    const places = PLACES.flatMap((place) => [...now.querySelectorAll<HTMLElement>(place)]);
    const add = button?.();
    quietly(() => focusFirstTaking(add ? [add, ...places] : places, taken));
  });
}

/** {@link clearKeepingFocus} for a button that stays, as `@atscript/vue-form` 0.1.238 calls it. */
export function removeKeepingFocus(remove: () => void, button: () => MaybeElement): Promise<void> {
  return clearKeepingFocus(remove, button(), button);
}

/** Where the focus can go after a row of an array is removed. */
export interface RowFocusTargets {
  /** Each row's element. */
  rows: () => readonly (Element | undefined)[];
  /** The button that removes `row`, not one of an array inside it. */
  removeButton: (row: Element) => HTMLElement | null | undefined;
  addButton: () => HTMLElement | null | undefined;
}

/**
 * Runs `remove`, which takes row `index` out of `rows()`. When that removed the focused element and
 * nothing else took focus, the focus goes to the remove button of the row now at `index`, else of
 * the row before, else to the add button. When none of them takes it: to the first field control
 * of those rows that does, without opening its list.
 */
export function removeRowKeepingFocus(
  remove: () => void,
  index: number,
  { rows, removeButton, addButton }: RowFocusTargets,
): Promise<void> {
  return refocusAfter(remove, addButton(), addButton, (add, taken) => {
    const now = rows();
    const near = [now[index], now[index - 1]].filter((row) => row !== undefined);
    const buttons = [...near.map(removeButton), add].filter((el) => !!el);
    if (focusFirstTaking(buttons, taken)) return;
    const controls = near.flatMap((row) => [
      ...row.querySelectorAll<HTMLElement>(FIELD_CONTROL_SELECTOR),
    ]);
    quietly(() => focusFirstTaking(controls, taken));
  });
}

/**
 * Runs `press`, what a button of a control with an input and chips does. When the button is gone or
 * disabled by it, and nothing else took focus, the focus goes to the input, without opening its
 * list. With `chip`, the one the press removes: to the button of the next chip, else of the one
 * before, else to the input.
 */
export async function pressKeepingFocus(
  press: () => void,
  input: () => MaybeElement,
  chip?: { index: number; buttons: () => ArrayLike<HTMLElement> | undefined },
): Promise<void> {
  const root = (input()?.getRootNode() ?? document) as Document | ShadowRoot;
  const pressed = root.activeElement as HTMLElement | null;
  press();
  await nextTick();
  const now = input();
  // A just-disabled element stays active until the next frame (Chromium). Safari gives a clicked
  // button no focus: what is around it has it, such as the popup, which Tab does not stop at.
  const isLeft =
    root.activeElement === pressed && (pressed?.matches(":disabled") || pressed?.tabIndex === -1);
  if (!now || !(isLeft || focusFree(now))) return;
  const buttons = chip?.buttons() ?? [];
  const near = chip ? [buttons[chip.index], buttons[chip.index - 1]] : [];
  ignoreEnterUntilReleased();
  quietly(() => {
    [...near, now].some((el) => {
      el?.focus();
      return !!el && root.activeElement === el;
    });
  });
}

/**
 * For the `keydown` of a button that adds or removes: a held Enter presses it once. Its repeats
 * would press the button the focus moved to.
 */
export function ignoreHeldEnter(event: KeyboardEvent): void {
  if (event.repeat && event.key === "Enter") event.preventDefault();
}

/**
 * For the `keydown` in the input of a list, in the capture phase: before the list itself, which
 * picks the marked option with Enter. While the list is `open`, Enter does not submit the form;
 * while its options are not those of the typed text yet (`pending`), it does not get to the list.
 * Returns whether it is such an Enter.
 */
export function enterInOpenList(
  event: KeyboardEvent,
  { open, pending = false }: { open: boolean; pending?: boolean },
): boolean {
  if (event.key !== "Enter" || !open) return false;
  // A button next to the input keeps its Enter.
  if ((event.target as Element).tagName !== "INPUT") return false;
  // An input method confirms its text with it. Safari tells by the `keyCode` alone.
  if (event.isComposing || event.keyCode === 229) {
    event.stopPropagation();
    return false;
  }
  event.preventDefault();
  if (pending) event.stopPropagation();
  return true;
}

const isPress = ({ key }: KeyboardEvent) => key === "Enter" || key === " ";

let ignoringEnter: AbortController | undefined;
/**
 * For a press that moves the focus to an input: until Enter is released, its repeats go nowhere.
 * They would submit the form from that input, or pick in its list; Space, which presses some
 * controls too, would type. Call it before the focus moves.
 */
export function ignoreEnterUntilReleased(): void {
  ignoringEnter?.abort();
  const over = (ignoringEnter = new AbortController());
  const options = { capture: true, signal: over.signal };
  window.addEventListener(
    "keydown",
    (event) => {
      if (!isPress(event)) return;
      if (event.repeat) {
        event.preventDefault();
        event.stopImmediatePropagation();
      } else {
        over.abort(); // pressed anew: released before, maybe outside the window
      }
    },
    options,
  );
  window.addEventListener("keyup", (event) => isPress(event) && over.abort(), options);
}

const TAB_STOPS =
  "a[href], area[href], button, input, select, textarea, summary, iframe, [contenteditable], [tabindex]";

/**
 * A dialog that keeps Tab inside: a modal one, or a dialog or popover of Radix or Reka. Those do
 * not say `aria-modal`; what they have in common is their state and that they take focus by script.
 */
const TAB_KEEPERS =
  ':is([role=dialog], [role=alertdialog]):is([aria-modal=true], [data-state][tabindex="-1"])';

/**
 * For Tab in an input with an open popup. The dialog or popover around it keeps the Tab key
 * inside, but not while a popup within has the say, as that of a combobox of Radix or Reka has. So
 * this does it: from the last control to the first one, and with Shift from the first to
 * the last. Otherwise, or with no dialog around, the browser moves the focus. Close the popup, too.
 */
export function keepTabInDialog(event: KeyboardEvent): void {
  if (event.key !== "Tab" || event.altKey || event.ctrlKey || event.metaKey) return;
  const from = event.target as HTMLElement;
  const dialog = from.closest(TAB_KEEPERS);
  if (!dialog) return;
  const stops = [...dialog.querySelectorAll<HTMLElement>(TAB_STOPS)].filter(
    (el) => el.tabIndex >= 0 && !el.matches(":disabled, input[type=hidden]") && isShown(el),
  );
  const [edge, to] = event.shiftKey ? [stops[0], stops.at(-1)] : [stops.at(-1), stops[0]];
  if (from !== edge) return;
  event.preventDefault();
  to?.focus();
}

/** Whether it is shown: neither it nor anything around it is hidden, or a closed section. */
const isShown = (el: Element) => el.checkVisibility?.({ visibilityProperty: true }) ?? true;

/** Whether it is a picker that holds a value: nothing to start with in a stored record. */
const isFilledPicker = (el: HTMLElement) =>
  el.matches("input[role=combobox]") && (el as HTMLInputElement).value !== "";

/**
 * For a dialog whose form has arrived: focuses the first field the user can edit, without opening
 * its list, else the submit button, else, in a form that is only read, the first button. A picker
 * that holds a value gets the focus only when there is no other field. Focus that
 * is on something in the dialog already stays there; the dialog itself has it while there is nothing
 * to edit yet. A field that is still loading (`aria-busy`, a picker) is waited for, unless it is
 * hidden: it loads when it shows.
 */
export function focusFirstField(dialog: HTMLElement | null | undefined): void {
  if (!dialog || !focusFree(dialog)) return;
  if (isFirstLoading(dialog)) {
    const loaded = new MutationObserver(() => {
      if (dialog.isConnected && focusFree(dialog) && isFirstLoading(dialog)) return;
      loaded.disconnect();
      if (dialog.isConnected) focusFirstField(dialog);
    });
    loaded.observe(dialog, {
      subtree: true,
      childList: true,
      attributeFilter: ["aria-busy", "style", "class", "hidden"],
    });
    return;
  }
  const places = [FIELD_CONTROL_SELECTOR, "[type=submit]"];
  // Not while the form is still to come: its first field would not get the focus any more.
  if (dialog.matches("form") || dialog.querySelector("form")) places.push("button");
  const [fields = [], ...buttons] = places.map((selector) => [
    ...dialog.querySelectorAll<HTMLElement>(selector),
  ]);
  const controls = [
    ...fields.filter((el) => !isFilledPicker(el)),
    ...fields.filter(isFilledPicker),
    ...buttons.flat(),
  ];
  if (controls.length > 0) {
    quietly(() => focusFirstTaking(controls.filter(isShown), () => !focusFree(dialog)));
  }
}

/** Whether the first field the user can edit, past filled pickers, is one that is still loading. */
function isFirstLoading(dialog: HTMLElement): boolean {
  const fields = dialog.querySelectorAll<HTMLElement>(`${FIELD_CONTROL_SELECTOR},[aria-busy=true]`);
  for (const el of fields) {
    const isLoading = el.matches("[aria-busy=true]");
    if (!isLoading && (el.tabIndex < 0 || el.matches(":disabled") || isFilledPicker(el))) continue;
    if (isShown(el)) return isLoading;
  }
  return false;
}

let quiet = false;
function quietly(focus: () => void): void {
  quiet = true;
  try {
    focus();
  } finally {
    quiet = false;
  }
}

/** Focuses `el`; a picker does not open its list for it ({@link isQuietFocus}). */
export function focusQuietly(el: HTMLElement | null | undefined): void {
  ignoreEnterUntilReleased();
  quietly(() => el?.focus());
}

/** Whether the focus event being handled comes from a focus that opens no list. */
export function isQuietFocus(): boolean {
  return quiet;
}

/**
 * Keep keyboard focus in `root` across a busy phase that makes it `inert` or
 * disables its controls (focus drops to `<body>`). Focus is free when it is on
 * `<body>`, nowhere, or on an element around `root` such as a dialog's focus
 * trap. The element of `root` that has focus as `busy()` turns true — or, when
 * focus is free then, the element of `root` focused last (a mouse click in
 * Safari does not focus the button it lands on) — gets focus back once `busy()`
 * is false and focus is free, else the first field control that takes it, an
 * `aria-invalid="true"` one first. Started once `root` is mounted.
 *
 * `flush: "sync"` for a busy phase whose first render already replaces `root`: the element with
 * the focus is then read as `busy()` changes. It has to turn false after a render.
 */
export function createBusyFocus(
  root: () => HTMLElement | null | undefined,
  busy: () => boolean | undefined,
  options?: Pick<WatchOptions, "flush">,
): Unit {
  // The element of `root` focused last, kept while focus is free and
  // forgotten once an element outside `root` takes focus.
  let last: Element | undefined;
  const track = () => {
    const el = root();
    if (el) last = focusedIn(el) ?? (focusFree(el) ? last : undefined);
  };
  let held: Element | undefined;
  const handle = async (isBusy: boolean | undefined) => {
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
      ignoreEnterUntilReleased();
      (focused as HTMLElement).focus();
      if (taken()) return;
    }
    const controls = [...now.querySelectorAll<HTMLElement>(FIELD_CONTROL_SELECTOR)];
    const invalid = controls.filter((el) => el.getAttribute("aria-invalid") === "true");
    focusFirstTaking([...invalid, ...controls], taken);
  };
  const phases = createWatcher(busy, handle, options);

  return {
    start() {
      document.addEventListener("focusin", track, true);
      const stop = phases.start();
      return () => {
        document.removeEventListener("focusin", track, true);
        stop();
      };
    },
  };
}

/** What has the focus, also inside a shadow root. */
function activeElement(): Element | null {
  let active = document.activeElement;
  while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
  return active;
}

/**
 * For a dialog or a sheet of your own: call it as that opens, before the focus moves, and what it
 * returns as that closes. The focus then goes back to `opener`, by default what had it, unless that
 * has left the page; a picker does not open its list for it. An entry of a menu is gone by then:
 * the menu's button stands for it. Safari gives a clicked button no focus: hand it over.
 */
export function rememberFocus(opener: Element | null = activeElement()): () => void {
  const button = opener?.closest("[role=menu]")?.getAttribute("aria-labelledby");
  const target = button ? opener!.ownerDocument.getElementById(button) : opener;
  return () => {
    if (target?.isConnected) focusQuietly(target as HTMLElement);
  };
}
