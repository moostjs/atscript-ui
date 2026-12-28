import { getUiTexts } from "@atscript/ui";
import { expect, it } from "vitest";
import { computed, nextTick, ref } from "vue";
import { createSelectionBanner } from "./selection-banner";
import { createMainActionListener } from "./main-action-registry";
import { startTableState } from "../__tests__/table-helpers";
import type { ReactiveTableState } from "./types";

it("the selection banner offers all matching rows, then says they are selected", () => {
  const { t } = getUiTexts();
  const offer = ref(false);
  const query = ref<unknown>(null);
  const mode = ref("multi");
  const pks = ref([1, 2]);
  const scope = ref<"page" | "loaded">("page");
  const state = {
    selectMode: mode,
    querySelection: query,
    selectAllOffer: offer,
    loadedEligiblePks: pks,
    selectedCount: computed(() => 40),
  } as unknown as ReactiveTableState;
  const { kind, text } = createSelectionBanner(state, { scope: () => scope.value, t });
  expect(kind.value).toBeNull();
  offer.value = true;
  expect(kind.value).toBe("offer");
  expect(text.value).toBe(t("UI_TABLE_SELECTED_PAGE", { count: 2 }));
  scope.value = "loaded";
  pks.value = [1];
  expect(text.value).toBe(t("UI_TABLE_SELECTED_LOADED_ONE", { count: 1 }));
  query.value = {};
  expect(kind.value).toBe("query");
  expect(text.value).toBe(t("UI_TABLE_SELECTED_MATCHING", { count: 40 }));
  mode.value = "none";
  expect(kind.value).toBeNull();
});

it("a main action listener is there while started and enabled", async () => {
  const { state } = startTableState();
  const enabled = ref(true);
  const unit = createMainActionListener(
    state,
    () => {},
    () => enabled.value,
  );
  const listens = () => state.hasMainActionListener.value;
  expect(listens()).toBe(false);
  const stop = unit.start();
  expect(listens()).toBe(true);
  enabled.value = false;
  await nextTick();
  expect(listens()).toBe(false);
  enabled.value = true;
  await nextTick();
  stop();
  expect(listens()).toBe(false);
  unit.start();
  expect(listens()).toBe(true);
});
