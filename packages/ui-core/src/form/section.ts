import { computed, watch, type ComputedRef, type Unit } from "../reactivity";
import { opensByDefault, type AsNestedSectionsStore } from "./sections-store";

/** What a section reads (reactive ones are followed). */
export interface SectionProps {
  /** Its key in the store: the absolute path of its field. */
  path: string;
  /** Its nesting level; the root (0), a form that is an array itself, starts open and is not in the store. */
  level: number;
  /** Starts open. */
  defaultOpen?: boolean;
}

/** A collapsible section; while started, it is in the form's store under its current path. */
export interface Section extends Unit {
  isOpen: ComputedRef<boolean>;
  setOpen: (open: boolean) => void;
  /** The number of errors inside it. */
  errorCount: ComputedRef<number>;
}

/** Without a `store` the section stays closed; `errorCounts` are `Form.descendantErrorCounts`. */
export function createSection(
  props: SectionProps,
  store: AsNestedSectionsStore | undefined,
  errorCounts?: ComputedRef<Map<string, number>>,
): Section {
  const path = () => (props.level > 0 && props.path) || undefined;

  // Until it enters the store: what it will be there (a server render starts nothing).
  let entered = false;
  const isOpen = computed(() => {
    if (props.level <= 0) return true;
    if (!store) return false;
    return store.isOpen(props.path) || (!entered && (!!props.defaultOpen || opensByDefault(store)));
  });
  const errorCount = computed(() => (props.path ? (errorCounts?.value.get(props.path) ?? 0) : 0));

  function setOpen(open: boolean) {
    const at = path();
    if (at) store?.setOpen(at, open);
  }

  /** Whether the section was open where it was last, when it left it. */
  let wasOpen: boolean | undefined;
  function leave(at: string | undefined) {
    if (!at || !store) return;
    wasOpen = store.isOpen(at);
    store.unregister(at);
  }
  function enter(at: string | undefined) {
    entered = true;
    if (!at || !store) return;
    store.register(at);
    if (wasOpen !== undefined) store.setOpen(at, wasOpen);
    else if (props.defaultOpen) store.setOpen(at, true);
  }

  function start(): () => void {
    enter(path());
    // A removed array row moves the rows below it up: each section takes its open state to its
    // new path. All of them leave their old path (before the render) before any claims its new
    // one (after it), as one row's new path is another's old one.
    const stops = [
      watch(
        () => props.path,
        (_path, old) => {
          if (props.level <= 0 || !old) return;
          leave(old);
          store?.setOpen(old, false);
        },
      ),
      watch(
        () => props.path,
        () => enter(path()),
        { flush: "post" },
      ),
    ];
    return () => {
      for (const stop of stops) stop();
      leave(path());
    };
  }

  return { isOpen, setOpen, errorCount, start };
}
