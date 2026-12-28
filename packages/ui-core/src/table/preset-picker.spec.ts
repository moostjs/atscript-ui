import { getUiTexts } from "@atscript/ui";
import { afterEach, describe, expect, it } from "vitest";
import { nextTick } from "vue";
import { createPresetPicker } from "./preset-picker";
import { noAnswer } from "../__tests__/dom-helpers";
import { presetRow, presetState } from "../__tests__/preset-helpers";
import { kbd } from "../__tests__/table-helpers";

const stops: (() => void)[] = [];
afterEach(() => {
  for (const stop of stops.splice(0)) stop();
});

/** Presses a key on the page; whether it was taken. */
function press(key: string, init: KeyboardEventInit = {}): boolean {
  const event = kbd({ key, ...init });
  window.dispatchEvent(event);
  return event.defaultPrevented;
}

function setup(...args: Parameters<typeof presetState>) {
  const table = presetState(...args);
  const picker = createPresetPicker(table.state, getUiTexts());
  const start = () => {
    const stop = picker.start();
    stops.push(stop);
    return stop;
  };
  const openMenu = async () => {
    picker.open.value = true;
    await nextTick();
  };
  return { ...table, picker, start, openMenu };
}

const standard = { id: "sys:standard", label: "Standard", content: {} } as never;

describe("createPresetPicker", () => {
  it("lists system presets, the user's own and the favourites of others", () => {
    const { picker, favorites } = setup(
      [
        presetRow("mine", { public: true }),
        presetRow("theirs", { user: "bob", userLabel: "Bob" }),
        presetRow("unstarred", { user: "bob" }),
      ],
      [standard],
    );
    favorites.value = ["mine", "theirs", "gone"];
    const [system, mine, fav] = picker.sections.value;
    expect([system!.showHeader, system!.items.map((i) => i.id)]).toEqual([false, ["sys:standard"]]);
    expect(mine!.items).toMatchObject([{ id: "mine", meta: "public", fav: true }]);
    expect(fav!.items).toMatchObject([{ id: "theirs", meta: "· Bob" }]);
  });

  it("offers to publish only when the server has said that the user may", () => {
    const { picker, capabilities } = setup([presetRow("mine")]);
    expect(picker.canPublish.value).toBe(false);
    capabilities.value = { canPublish: true, presetLimit: 10, userId: "alice" };
    expect(picker.canPublish.value).toBe(true);
    capabilities.value = { canPublish: false, presetLimit: 10, userId: "alice" };
    expect(picker.canPublish.value).toBe(false);
  });

  it("the save-as form starts from the active preset", () => {
    const { picker, activeId } = setup([presetRow("narrow")]);
    activeId.value = "narrow";
    picker.openSaveAs();
    expect(picker.saveAs.label.value).toContain("narrow");
    expect(picker.saveAs.aspects.value).toEqual({ columns: true, filters: false });
  });

  it("saves a new preset once, with what is ticked, and closes", async () => {
    const { picker, writes } = setup([]);
    picker.open.value = true;
    picker.openSaveAs();
    picker.saveAs.label.value = " Mine ";
    picker.saveAs.public.value = true;
    picker.toggleAspect("filters", false);
    await Promise.all([picker.commitSaveAs(), picker.commitSaveAs()]);
    expect(writes.saveAs.mock.calls).toEqual([
      ["Mine", { aspects: { columns: true, filters: false }, public: true }],
    ]);
    expect([picker.open.value, picker.saveAs.open.value]).toEqual([false, false]);
    picker.saveAs.label.value = "  ";
    await picker.commitSaveAs();
    expect(writes.saveAs).toHaveBeenCalledTimes(1);
  });

  it("a refused save keeps the form open and says why, until the menu closes", async () => {
    const { picker, writes, lastError, start, openMenu } = setup([]);
    start();
    await openMenu();
    picker.openSaveAs();
    picker.saveAs.label.value = "Taken";
    writes.saveAs.mockImplementation(async () => {
      lastError.value = new Error("name taken");
      throw lastError.value;
    });
    await picker.commitSaveAs();
    expect(picker.saveAs.open.value).toBe(true);
    expect(picker.errorText.value).toBe("name taken");
    picker.open.value = false;
    await nextTick();
    expect(picker.errorText.value).toBe("");
  });

  it("a save without an answer says so in words", async () => {
    const { picker, lastError } = setup([]);
    for (const error of [noAnswer(), new DOMException("aborted", "AbortError")]) {
      lastError.value = error as Error;
      expect(picker.errorText.value).toContain("The server did not answer.");
    }
  });

  it("only a preset the user may overwrite can be saved", () => {
    const { picker, isDirty, canSaveActive } = setup([]);
    isDirty.value = true;
    expect(picker.canSave.value).toBe(false);
    canSaveActive.value = true;
    expect(picker.canSave.value).toBe(true);
  });

  it("takes its keys in the open menu, not while a name is typed", async () => {
    const { picker, isDirty, writes, start, openMenu } = setup([]);
    start();
    expect(press("a")).toBe(false);
    await openMenu();
    expect([press("r"), press("s"), press("a", { metaKey: true })]).toEqual([false, false, false]);
    isDirty.value = true;
    expect(press("r")).toBe(true);
    expect(writes.resetActive).toHaveBeenCalledTimes(1);
    await openMenu();
    expect(press("A")).toBe(true);
    expect(picker.saveAs.open.value).toBe(true);
    expect(press("r")).toBe(false);
  });

  it("listens to nothing before its start and after its stop, and starts again", async () => {
    const { picker, start, openMenu } = setup([]);
    await openMenu();
    expect(press("a")).toBe(false);
    start()();
    expect(press("a")).toBe(false);
    start();
    expect(press("a")).toBe(true);
    expect(picker.saveAs.open.value).toBe(true);
  });
});
