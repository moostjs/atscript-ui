import { ref, toValue, type MaybeRefOrGetter, type Ref } from "../reactivity";

/**
 * Which sections of a form are open, each by the path of its field. A form has one of its own; a
 * page that makes it can open and close them all, also those of several forms. Sections start
 * closed, but for `defaultOpen`.
 */
export interface AsNestedSectionsStore {
  /** The paths of the open sections. */
  open: Ref<Set<string>>;
  /** Tells of a section that is on the page: `expandAll` opens those. */
  register: (id: string) => void;
  unregister: (id: string) => void;
  toggle: (id: string) => void;
  setOpen: (id: string, open: boolean) => void;
  isOpen: (id: string) => boolean;
  expandAll: () => void;
  collapseAll: () => void;
  /** Whether every section on the page is open. */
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
