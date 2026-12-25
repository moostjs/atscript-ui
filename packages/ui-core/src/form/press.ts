/**
 * What ends a press. The `mouseup` can go missing: to a menu, a drag, a scroll or another window.
 * The next move of the mouse then comes without its button.
 */
const RELEASES = [
  "mouseup",
  "mousemove",
  "pointerup",
  "pointercancel",
  "contextmenu",
  "dragend",
  "blur",
];

/**
 * Calls `released` once the main button of the mouse, the pen or the finger is up again and the
 * click it makes has been handled. Returns the cancel.
 */
export function onceReleased(released: () => void): () => void {
  const press = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  function onRelease(event: Event) {
    // Of the window, not of an element in it.
    if (event.type === "blur" && event.target instanceof Node) return;
    if (/^(mouse|pointer)/.test(event.type) && (event as MouseEvent).buttons & 1) return;
    press.abort();
    // The click comes right after, in the same task, and with it the focus a label gives its input.
    timer = setTimeout(released);
  }
  for (const type of RELEASES) {
    window.addEventListener(type, onRelease, { capture: true, signal: press.signal });
  }
  return () => {
    press.abort();
    clearTimeout(timer);
  };
}

/** What waits for the end of the press that goes on; `undefined` while nothing is pressed. */
let waiting: (() => void)[] | undefined;
let cancelRelease: (() => void) | undefined;
let following = 0;
let unfollow: AbortController | undefined;

/**
 * Runs `act`, which changes what the page shows because a field is left, at once, or after the
 * press that goes on: the press that takes the focus from a field moves the button it is on, when
 * a message shows above it, and a button that is not under the pointer any more gets no click.
 *
 * `act` runs as the click begins, before any handler of it, so what the click does finds
 * everything as if it had not waited. Without a click it runs once the button is released.
 */
export function afterPress(act: () => void): void {
  if (waiting) waiting.push(act);
  else act();
}

function endPress(): void {
  const acts = waiting ?? [];
  waiting = undefined;
  cancelRelease?.();
  cancelRelease = undefined;
  for (const act of acts) act();
}

/** Lets {@link afterPress} know of presses, while a form is on the page. Returns the stop. */
export function followPresses(): () => void {
  if (typeof window === "undefined") return () => {};
  if (following++ === 0) {
    const options = { capture: true, signal: (unfollow = new AbortController()).signal };
    const onPress = ({ button }: MouseEvent) => {
      if (button !== 0) return;
      waiting ??= [];
      cancelRelease?.();
      cancelRelease = onceReleased(endPress);
    };
    // The browser moves the focus at `mousedown`, also after a tap; a script may at `pointerdown`.
    window.addEventListener("pointerdown", onPress, options);
    window.addEventListener("mousedown", onPress, options);
    window.addEventListener("click", endPress, options);
  }
  let stopped = false;
  return () => {
    if (stopped) return;
    stopped = true;
    if (--following > 0) return;
    unfollow?.abort();
    endPress();
  };
}
