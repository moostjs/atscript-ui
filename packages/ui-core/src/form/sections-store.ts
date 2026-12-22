import { ref, toValue, type MaybeRefOrGetter, type Ref } from "../reactivity";

/**
 * Reactive open/closed registry for collapsible object sections rendered
 * by `AsObject`. One per form, so the entire form shares it; consumers (page
 * chrome, devtools, dialogs) read it from the context to drive Expand-all /
 * Collapse-all UI without prop drilling.
 *
 * **Default state is closed** (see `defaultOpen` of
 * {@link createNestedSectionsStore}). IDs otherwise only enter `open` when explicitly
 * expanded (user click, native `<details>` toggle, programmatic
 * `setOpen` / `expandAll`). The native `<details>` toggle event syncs
 * back via `setOpen(id, open)` (idempotent, so browser find-in-page
 * auto-opens don't fight the store).
 */
export interface AsNestedSectionsStore {
  open: Ref<Set<string>>;
  register: (id: string) => void;
  unregister: (id: string) => void;
  toggle: (id: string) => void;
  setOpen: (id: string, open: boolean) => void;
  isOpen: (id: string) => boolean;
  expandAll: () => void;
  collapseAll: () => void;
  allOpen: () => boolean;
}

const defaults = new WeakMap<AsNestedSectionsStore, () => boolean>();

/** Whether a section that appears now starts open in `store`. */
export function opensByDefault(store: AsNestedSectionsStore): boolean {
  return defaults.get(store)?.() ?? false;
}

/**
 * `defaultOpen`: a section starts open when it appears — also one that appears later
 * (an added optional object, a switched variant).
 */
export function createNestedSectionsStore(
  options: { defaultOpen?: MaybeRefOrGetter<boolean | undefined> } = {},
): AsNestedSectionsStore {
  // `ref(new Set())` proxies the Set so `.add` / `.delete` / `.size` are
  // reactive — no need to reassign with a fresh Set on every mutation.
  const open = ref<Set<string>>(new Set());
  const registered = ref<Set<string>>(new Set());

  const store: AsNestedSectionsStore = {
    open,
    register(id) {
      registered.value.add(id);
      if (toValue(options.defaultOpen)) open.value.add(id);
    },
    unregister(id) {
      registered.value.delete(id);
    },
    toggle(id) {
      if (open.value.has(id)) open.value.delete(id);
      else open.value.add(id);
    },
    setOpen(id, isOpen) {
      if (isOpen) {
        if (!open.value.has(id)) open.value.add(id);
      } else if (open.value.has(id)) {
        open.value.delete(id);
      }
    },
    isOpen(id) {
      return open.value.has(id);
    },
    expandAll() {
      for (const id of registered.value) open.value.add(id);
    },
    collapseAll() {
      open.value.clear();
    },
    allOpen() {
      return open.value.size === registered.value.size;
    },
  };
  defaults.set(store, () => !!toValue(options.defaultOpen));
  return store;
}
