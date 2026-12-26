import { ref, type VNode } from "vue";

/** Focuses the first enabled item of a menu, from its content's `@open-auto-focus`. */
export function focusFirstItem(event: Event) {
  const item = (event.target as Element).querySelector<HTMLElement>(
    '[role^="menuitem"]:not([data-disabled])',
  );
  if (!item) return;
  event.preventDefault();
  item.focus({ preventScroll: true });
}

/** The menu goes away, so its button has the focus: what the item opens gives it back to that. */
export function focusMenuButton() {
  const menu = document.activeElement?.closest("[role=menu]");
  const button = document.getElementById(menu?.getAttribute("aria-labelledby") ?? "");
  button?.focus({ preventScroll: true });
}

/**
 * Keeps a reka overlay — a dropdown menu (`"menu"`) or a popover
 * (`"dialog"`) — unmounted until it is first opened, so a closed overlay
 * renders its trigger alone instead of the whole reka tree.
 *
 * While `mounted` is false the component renders the trigger with
 * `closedTrigger` merged onto it (through reka's `Slot` when the trigger is
 * slot content): the attributes reka puts on a closed trigger and the
 * listeners reka's own trigger opens on — a click for both, plus
 * Enter / Space / ArrowDown for a menu. The first open sets `mounted` and
 * `open` together, so the reka tree mounts already open; it owns every later
 * open, close and focus move for as long as it stays mounted.
 *
 * The reka tree brings its own trigger element. Bind `onTriggerMounted` as
 * the reka trigger's `@vue:mounted`: when focus was on or inside the closed
 * trigger, the new one takes it before reka's content looks for where focus
 * came from.
 *
 * A menu also binds `onOpenAutoFocus` as its content's `@open-auto-focus`.
 * Reka focuses a menu's first item on a keyboard open only once its keyboard
 * tracker — started by a mounted menu root — has seen a key, and the key that
 * opens a lazy menu comes before its root mounts. So on the first open, when
 * it came from a key, this handler focuses the first enabled item itself;
 * every other open keeps reka's own focus.
 *
 * A menu whose reka root can unmount while its component stays (a `v-if`
 * branch around it) binds `onRootUnmounted` as the root's `@vue:unmounted`:
 * it returns to the closed lazy state, so the tree does not mount open again
 * by itself.
 *
 * Internal (Tier 3) — not exported from the package entry.
 */
export function useLazyOverlay(popup: "menu" | "dialog") {
  const open = ref(false);
  const mounted = ref(false);
  let refocus = false;
  let keyboardOpen = false;
  function show(event: Event) {
    refocus = (event.currentTarget as Element).contains(document.activeElement);
    keyboardOpen = event.type === "keydown";
    mounted.value = true;
    open.value = true;
  }
  function onTriggerMounted(vnode: VNode) {
    if (refocus) {
      // Slot content that starts with a comment renders as a fragment, whose
      // `el` is its start anchor: the trigger is the next element, as reka finds it.
      const node = vnode.el as Element;
      const el = node.nodeType === Node.ELEMENT_NODE ? node : node.nextElementSibling;
      (el as HTMLElement | null)?.focus({ preventScroll: true });
    }
    refocus = false;
  }
  function onOpenAutoFocus(event: Event) {
    if (!keyboardOpen) return;
    keyboardOpen = false;
    focusFirstItem(event);
  }
  function onRootUnmounted() {
    mounted.value = false;
    open.value = false;
    refocus = false;
    keyboardOpen = false;
  }
  const menu = popup === "menu";
  const closedTrigger = {
    type: "button" as const,
    "aria-haspopup": popup,
    "aria-expanded": false,
    "data-state": "closed",
    onClick: menu
      ? (event: MouseEvent) => {
          if (event.button === 0 && !event.ctrlKey) show(event);
        }
      : show,
    onKeydown: menu
      ? (event: KeyboardEvent) => {
          if (event.key === "Enter" || event.key === " " || event.key === "ArrowDown") {
            event.preventDefault();
            show(event);
          }
        }
      : undefined,
  };
  return { open, mounted, closedTrigger, onTriggerMounted, onOpenAutoFocus, onRootUnmounted };
}
