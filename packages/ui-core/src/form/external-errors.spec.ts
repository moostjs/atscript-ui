import { describe, expect, it } from "vitest";
import { nextTick, ref } from "vue";
import { createExternalErrors } from "./external-errors";

/** Started dismissal state over a `ref`, whose identity the test can swap. */
function startWithSource(initial: Record<string, string | undefined> | undefined) {
  const source = ref<Record<string, string | undefined> | undefined>(initial);
  const errors = createExternalErrors({ source: () => source.value });
  return { source, errors, stop: errors.start() };
}

describe("createExternalErrors", () => {
  it("returns undefined effective when source is undefined", () => {
    const { errors } = startWithSource(undefined);
    expect(errors.effective.value).toBeUndefined();
    expect(errors.formError.value).toBeUndefined();
    expect(errors.isFormDismissed.value).toBe(false);
  });

  it("exposes leaf errors via `effective` (without `__form`)", () => {
    const { errors } = startWithSource({
      name: "bad name",
      __form: "form-level",
      "details.email": "bad email",
    });
    expect(errors.effective.value).toEqual({
      name: "bad name",
      "details.email": "bad email",
    });
    expect(errors.formError.value).toBe("form-level");
  });

  it("`dismissAt(path)` removes that leaf from `effective` (idempotent)", async () => {
    const { errors } = startWithSource({ name: "bad", email: "still bad" });
    errors.dismissAt("name");
    await nextTick();
    expect(errors.effective.value).toEqual({ email: "still bad" });

    // Calling again is a no-op (no thrown error, no Set churn).
    errors.dismissAt("name");
    await nextTick();
    expect(errors.effective.value).toEqual({ email: "still bad" });
  });

  it("`dismissForm()` flips `isFormDismissed` and hides `formError`", async () => {
    const { errors } = startWithSource({ __form: "down for maintenance" });
    expect(errors.formError.value).toBe("down for maintenance");
    errors.dismissForm();
    await nextTick();
    expect(errors.formError.value).toBeUndefined();
    expect(errors.isFormDismissed.value).toBe(true);
  });

  it("identity-reset re-arms all dismissals when source changes reference", async () => {
    const { source, errors } = startWithSource({
      name: "bad",
      __form: "down",
    });
    errors.dismissAt("name");
    errors.dismissForm();
    await nextTick();
    expect(errors.effective.value).toEqual({});
    expect(errors.formError.value).toBeUndefined();

    // Fresh server response — new identity, dismissals reset.
    source.value = { name: "still bad", __form: "still down" };
    await nextTick();
    expect(errors.effective.value).toEqual({ name: "still bad" });
    expect(errors.formError.value).toBe("still down");
    expect(errors.isFormDismissed.value).toBe(false);
  });

  it("fresh errors count at once, and still after an edit made with them", async () => {
    const { source, errors, stop } = startWithSource({ name: "bad" });
    errors.dismissAt("name");
    source.value = { name: "bad" };
    expect(errors.effective.value).toEqual({ name: "bad" });
    // What a control does that empties its value for a new challenge.
    errors.dismissAt("name");
    await nextTick();
    expect(errors.effective.value).toEqual({ name: "bad" });
    stop();
    errors.dismissAt("name");
    source.value = { name: "bad" };
    await nextTick();
    expect(errors.effective.value).toEqual({});
  });

  it("in-place mutation of source does NOT reset dismissals", async () => {
    const errs = { name: "bad" } as Record<string, string | undefined>;
    const { errors } = startWithSource(errs);
    errors.dismissAt("name");
    await nextTick();
    expect(errors.effective.value).toEqual({});

    // Same identity, mutated content. Dismissal must survive.
    errs.name = "still bad (different message)";
    // The source ref's `.value` reference didn't change — Vue won't
    // schedule a watcher tick. Manually settle the queue and assert the
    // dismissal is still in effect.
    await nextTick();
    expect(errors.effective.value).toEqual({});
  });

  it("`reset()` un-dismisses everything without changing source identity", async () => {
    const { errors } = startWithSource({ a: "x", __form: "form" });
    errors.dismissAt("a");
    errors.dismissForm();
    await nextTick();
    expect(errors.effective.value).toEqual({});
    expect(errors.formError.value).toBeUndefined();

    errors.reset();
    await nextTick();
    expect(errors.effective.value).toEqual({ a: "x" });
    expect(errors.formError.value).toBe("form");
  });

  it("`dismissAt('')` is a no-op (no allocation, no add)", async () => {
    const { errors } = startWithSource({ name: "bad" });
    errors.dismissAt("");
    await nextTick();
    expect(errors.effective.value).toEqual({ name: "bad" });
  });

  it("a stopped one keeps its dismissals, and catches up with fresh errors on the next start", async () => {
    const { source, errors, stop } = startWithSource({ name: "bad" });
    errors.dismissAt("name");
    stop();
    errors.start()();
    expect(errors.effective.value).toEqual({});

    source.value = { name: "still bad" };
    await nextTick();
    expect(errors.effective.value).toEqual({});
    errors.start();
    expect(errors.effective.value).toEqual({ name: "still bad" });
  });
});
