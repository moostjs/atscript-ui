import { computed, type ComputedRef } from "../reactivity";
import type { UiT } from "@atscript/ui";
import type { ReactiveTableState } from "./types";

export interface SelectionBannerOptions {
  /** What "loaded" means to the renderer: a page of rows, or all it has loaded. */
  scope: () => "page" | "loaded";
  t: UiT;
}

/**
 * The banner of a multi-select table that offers "Select all N matching" (`"offer"`, once every
 * loaded row is picked), or says that a query selection is held (`"query"`).
 */
export interface SelectionBanner {
  /** `null`: no banner. */
  kind: ComputedRef<"offer" | "query" | null>;
  /** Rows the offer says are selected. */
  loadedCount: ComputedRef<number>;
  text: ComputedRef<string>;
}

export function createSelectionBanner(
  state: ReactiveTableState,
  { scope, t }: SelectionBannerOptions,
): SelectionBanner {
  const kind = computed(() => {
    if (state.selectMode.value !== "multi") return null;
    if (state.querySelection.value) return "query";
    return state.selectAllOffer.value ? "offer" : null;
  });
  const loadedCount = computed(() => state.loadedEligiblePks.value.length);
  const text = computed(() => {
    if (kind.value !== "offer") {
      const count = state.selectedCount.value;
      return count === 1
        ? t("UI_TABLE_SELECTED_MATCHING_ONE", { count })
        : t("UI_TABLE_SELECTED_MATCHING", { count });
    }
    const page = scope() === "page";
    const count = loadedCount.value;
    if (count === 1) {
      return t(page ? "UI_TABLE_SELECTED_PAGE_ONE" : "UI_TABLE_SELECTED_LOADED_ONE", { count });
    }
    return t(page ? "UI_TABLE_SELECTED_PAGE" : "UI_TABLE_SELECTED_LOADED", { count });
  });
  return { kind, loadedCount, text };
}
