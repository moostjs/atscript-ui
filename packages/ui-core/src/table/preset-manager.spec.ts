import { getUiTexts } from "@atscript/ui";
import { describe, expect, it } from "vitest";
import { nextTick } from "vue";
import { createPresetManager } from "./preset-manager";
import { presetRow, presetState } from "../__tests__/preset-helpers";

function setup() {
  const table = presetState([
    presetRow("a"),
    presetRow("b", { public: true }),
    presetRow("c", { user: "bob" }),
  ]);
  const manager = createPresetManager(table.state, getUiTexts());
  const open = async () => {
    table.dialogOpen.value = true;
    await nextTick();
  };
  const row = (id: string) =>
    manager.sections.value.flatMap((s) => s.rows).find((r) => r.id === id)!;
  const rename = (id: string, label: string) => {
    manager.startRename(row(id));
    manager.editingValue.value = label;
    manager.stageRename();
    manager.endRename();
  };
  return { ...table, manager, open, row, rename };
}

describe("createPresetManager", () => {
  it("takes the server's state when the dialog opens, also when it is open at the start", async () => {
    const { manager, open, defaultId } = setup();
    defaultId.value = "a";
    await open();
    expect(manager.defaultId.value).toBeNull();
    manager.start();
    expect(manager.defaultId.value).toBe("a");
    expect(manager.isDirty.value).toBe(false);
  });

  it("has the server's state at once when it is made for an open dialog", () => {
    const { state, dialogOpen, defaultId } = setup();
    defaultId.value = "a";
    dialogOpen.value = true;
    expect(createPresetManager(state, getUiTexts()).defaultId.value).toBe("a");
  });

  it("finds rows by name and owner, and leaves out empty sections", async () => {
    const { manager, open } = setup();
    manager.start();
    await open();
    expect(manager.sections.value.map((s) => [s.kind, s.rows.map((r) => r.id)])).toEqual([
      ["owned", ["a", "b"]],
      ["public", ["c"]],
    ]);
    manager.search.value = "BOB";
    expect(manager.sections.value.map((s) => s.kind)).toEqual(["public"]);
    expect(manager.matchCount.value).toBe(1);
  });

  it("stages every change, writes them in one go, applies last and closes", async () => {
    const { manager, open, rename, writes, dialogOpen } = setup();
    manager.start();
    await open();
    rename("a", "Alpha");
    manager.toggleFavorite("c");
    manager.toggleDefault("a");
    manager.togglePublic("b");
    manager.activeId.value = "a";
    expect(Object.values(writes).every((write) => write.mock.calls.length === 0)).toBe(true);
    await manager.save();
    expect(writes.rename.mock.calls).toEqual([["a", "Alpha"]]);
    expect(writes.setFavorites.mock.calls).toEqual([[["c"]]]);
    expect(writes.setDefault.mock.calls).toEqual([["a"]]);
    expect(writes.togglePublic.mock.calls).toEqual([["b"]]);
    expect(writes.apply.mock.calls).toEqual([["a"]]);
    expect(dialogOpen.value).toBe(false);
  });

  it("writes nothing else for a preset that is deleted", async () => {
    const { manager, open, rename, writes, defaultId } = setup();
    defaultId.value = "b";
    manager.start();
    await open();
    rename("a", "Alpha");
    manager.togglePublic("a");
    manager.activeId.value = "a";
    manager.toggleDefault("a");
    manager.toggleDeleted("a");
    await manager.save();
    expect(writes.remove.mock.calls).toEqual([["a"]]);
    expect(writes.setDefault.mock.calls).toEqual([[null]]);
    for (const write of [writes.rename, writes.togglePublic, writes.apply]) {
      expect(write).not.toHaveBeenCalled();
    }
  });

  it("does not touch the default when only its preset is deleted", async () => {
    const { manager, open, writes, defaultId } = setup();
    defaultId.value = "a";
    manager.start();
    await open();
    manager.toggleDeleted("a");
    await manager.save();
    expect(writes.setDefault).not.toHaveBeenCalled();
  });

  // WHY: a tab that only deleted a preset took back the default that another tab had just chosen.
  it("what another tab changes meanwhile stays, beside what is staged here", async () => {
    const { manager, open, defaultId, favorites, writes } = setup();
    manager.start();
    await open();
    manager.toggleDeleted("a");
    manager.toggleFavorite("c");
    defaultId.value = "b";
    favorites.value = ["d"];
    await nextTick();
    expect(manager.defaultId.value).toBe("b");
    expect([...manager.favoriteIds.value]).toEqual(["d", "c"]);
    await manager.save();
    expect(writes.setDefault).not.toHaveBeenCalled();
    expect(writes.remove.mock.calls).toEqual([["a"]]);
  });

  it("keeps the changes that failed, with the reason, and drops the written ones", async () => {
    const { manager, open, rename, row, writes, dialogOpen } = setup();
    manager.start();
    await open();
    rename("a", "Taken");
    rename("b", "Free");
    manager.toggleDeleted("b");
    manager.togglePublic("a");
    writes.rename.mockRejectedValueOnce(new Error("name taken"));
    await manager.save();
    expect(dialogOpen.value).toBe(true);
    expect(manager.errorText.value).toBe("name taken");
    expect(row("a")).toMatchObject({ label: "Taken", pendingLabel: true, isPublic: false });
    expect(manager.deletedIds.value.size).toBe(0);
    writes.rename.mockRejectedValue(new Error("no"));
    writes.remove.mockRejectedValue(new Error("no"));
    manager.toggleDeleted("b");
    await manager.save();
    expect(manager.errorText.value).toBe(getUiTexts().t("UI_PRESET_CHANGES_FAILED", { count: 2 }));
    expect([...manager.deletedIds.value]).toEqual(["b"]);
  });

  it("keeps the message of a failed save until the dialog opens again", async () => {
    const { manager, open, rename, writes, dialogOpen } = setup();
    manager.start();
    await open();
    rename("a", "Taken");
    writes.rename.mockRejectedValueOnce(new Error("name taken"));
    await manager.save();
    await nextTick();
    expect(manager.errorText.value).toBe("name taken");
    dialogOpen.value = false;
    await nextTick();
    await open();
    expect(manager.errorText.value).toBe("");
  });

  it("an empty or unchanged name is no rename", async () => {
    const { manager, open, rename } = setup();
    manager.start();
    await open();
    rename("a", "x");
    expect(manager.isDirty.value).toBe(true);
    rename("a", " ");
    expect(manager.isDirty.value).toBe(false);
    rename("a", " a ");
    expect(manager.isDirty.value).toBe(false);
    manager.startRename({ ...manager.sections.value[1]!.rows[0]! });
    expect(manager.editingId.value).toBeNull();
  });

  it("lets a preset go public only when the server allows it, and back always", async () => {
    const { manager, open, row, capabilities } = setup();
    manager.start();
    await open();
    // Not known yet, or refused.
    expect(manager.canTogglePublic(row("a"))).toBe(false);
    expect(manager.canTogglePublic(row("b"))).toBe(true);
    capabilities.value = { canPublish: true, presetLimit: 5 } as never;
    expect(manager.canTogglePublic(row("a"))).toBe(true);
    capabilities.value = { canPublish: false, presetLimit: 5 } as never;
    expect(manager.canTogglePublic(row("a"))).toBe(false);
    expect(manager.canTogglePublic(row("b"))).toBe(true);
    expect(manager.canTogglePublic(row("c"))).toBe(false);
    expect(manager.counterText.value).toBe("2 / 5");
  });

  it("speaks of owners and of what is public only where there is something to say", async () => {
    const { manager, open, row, presets, capabilities } = setup();
    const shows = () => [manager.showsOwners.value, manager.showsPublic.value];
    const [own, ownPublic, ofBob] = presets.value;
    manager.start();
    await open();
    capabilities.value = { canPublish: true, presetLimit: 5 } as never;
    presets.value = [];
    expect(shows()).toEqual([true, true]);
    for (const refused of [{ canPublish: false, presetLimit: 5 } as never, null]) {
      capabilities.value = refused;
      presets.value = [own!];
      expect(shows()).toEqual([false, false]);
      manager.search.value = "you";
      expect(manager.matchCount.value).toBe(0);
      presets.value = [own!, ofBob!];
      expect(shows()).toEqual([true, false]);
      expect(manager.matchCount.value).toBe(1);
      manager.search.value = "";
    }
    // Made public while the user might.
    presets.value = [own!, ownPublic!];
    expect(shows()).toEqual([false, true]);
    manager.togglePublic("b");
    expect(row("b").isPublic).toBe(false);
    // The change can be taken back until it is saved.
    expect(shows()).toEqual([false, true]);
    expect(manager.canTogglePublic(row("b"))).toBe(true);
  });

  it("discard drops the changes", async () => {
    const { manager, open, dialogOpen } = setup();
    manager.start();
    await open();
    manager.toggleDeleted("a");
    manager.discard();
    expect(manager.isDirty.value).toBe(false);
    expect(dialogOpen.value).toBe(false);
  });

  it("a stop and start keeps the changes of a dialog that stayed open", async () => {
    const { manager, open, dialogOpen } = setup();
    const stop = manager.start();
    await open();
    manager.toggleDeleted("a");
    stop();
    const again = manager.start();
    expect([...manager.deletedIds.value]).toEqual(["a"]);
    dialogOpen.value = false;
    await nextTick();
    await open();
    expect(manager.isDirty.value).toBe(false);
    again();
  });
});
