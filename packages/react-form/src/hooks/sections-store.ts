import {
  createNestedSectionsStore,
  type AsNestedSectionsStore as CoreStore,
} from "@atscript/ui-core/form";

/**
 * The open sections of a form, or of several, each by the path of its field: what
 * {@link createAsNestedSectionsStore} makes. Its functions are for event handlers; a component
 * reads what is open with `useAsNestedSections`.
 */
export interface AsNestedSectionsStore extends Omit<
  CoreStore,
  "open" | "register" | "unregister"
> {}

/** The whole store, which the core works with. */
export const storeOf = (store: AsNestedSectionsStore | undefined) => store as CoreStore | undefined;

/**
 * The open sections of one form or several, for a page with its own "Expand all": `sections` of
 * `useAsForm`. `defaultOpen`: sections start open, also those that appear later; a function is
 * asked for each.
 */
export const createAsNestedSectionsStore: (options?: {
  defaultOpen?: boolean | (() => boolean | undefined) | undefined;
}) => AsNestedSectionsStore = createNestedSectionsStore;
