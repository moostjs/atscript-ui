import { createFormDef } from "@atscript/ui";
import { describe, expect, it } from "vitest";
import { reactive } from "vue";
import { MultiFieldForm } from "../__tests__/fixtures/defaults-form.as";
import { createAsFormPatch } from "./form-patch";

function track(value?: Record<string, unknown>) {
  const def = createFormDef(MultiFieldForm);
  const data = reactive<Record<string, unknown>>({ value });
  return {
    data,
    tracker: createAsFormPatch(
      () => def,
      () => data,
    ),
  };
}

describe("createAsFormPatch", () => {
  it("a loaded row becomes the baseline while started only, and at the next start", () => {
    const { data, tracker } = track({ name: "", age: 0 });
    data.value = { name: "Alice", age: 30 };
    expect(tracker.handle.isDirty.value).toBe(true);

    const stop = tracker.start();
    expect(tracker.handle.isDirty.value).toBe(false);
    data.value = { name: "Bob", age: 31 };
    expect(tracker.handle.isDirty.value).toBe(false);

    stop();
    data.value = { name: "Carol", age: 32 };
    expect(tracker.handle.isDirty.value).toBe(true);
    tracker.start();
    expect(tracker.handle.isDirty.value).toBe(false);
  });

  it("a restart keeps the edits and their baseline", () => {
    const { data, tracker } = track({ name: "Alice", age: 30 });
    const stop = tracker.start();
    (data.value as { name: string }).name = "Bob";
    stop();
    tracker.start();
    expect(tracker.handle.getPatch()).toEqual({ name: "Bob" });
  });
});
