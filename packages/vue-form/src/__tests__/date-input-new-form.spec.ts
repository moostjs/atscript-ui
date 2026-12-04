import { describe, expect, it } from "vitest";
import { nextTick } from "vue";
import type { AsFormExposed } from "../components/types";
import { fieldOf, mountForm, pickVariant } from "./helpers";
import { DateAddForm, NewEventForm } from "./fixtures/date-input-forms.as";

describe("a required timestamp in a new form (since 0.1.209)", () => {
  // WHY: it started at 0 — 1 January 1970, which the date input shows as empty — and a submit
  // sent that without a date picked.
  it("starts unset, is marked and refuses a submit until a date is picked; a plain number starts at 0", async () => {
    const { wrapper, formData } = mountForm(NewEventForm);
    await nextTick();
    expect(formData.value).toStrictEqual({ seats: 0 });
    const starts = fieldOf(wrapper, "Starts");
    const input = starts.find<HTMLInputElement>("input");
    expect(input.element.value).toBe("");
    expect(starts.classes()).toContain("required");
    expect(input.attributes("aria-required")).toBe("true");

    const vm = wrapper.vm as unknown as AsFormExposed;
    expect(vm.submit()).toMatchObject({ ok: false, errors: [{ path: "startsAt" }] });
    expect(wrapper.emitted("submit")).toBeUndefined();

    await input.setValue("2026-12-04T09:30");
    const at = new Date(2026, 11, 4, 9, 30).getTime();
    expect(vm.submit()).toEqual({ ok: true, data: { startsAt: at, seats: 0 } });
  });
});

describe("a date added to a new form (since 0.1.209)", () => {
  // WHY: an added array item started at 0 — 1 January 1970, shown as no date, yet valid and sent.
  it("an added array item starts unset and is refused until a date is picked", async () => {
    const { wrapper, formData } = mountForm(DateAddForm);
    await wrapper.find(".as-array-add-btn").trigger("click");
    expect(formData.value.dates).toStrictEqual([undefined]);
    const vm = wrapper.vm as unknown as AsFormExposed;
    expect(vm.submit()).toMatchObject({ ok: false, errors: [{ path: "dates.0" }] });
    formData.value.dates[0] = 1;
    expect(vm.submit()).toEqual({ ok: true, data: { dates: [1], dueAt: null } });
  });

  // WHY: switching a nullable date from Null to its date gave 0 — 1 January 1970 — and a submit sent it.
  it("a required nullable date switched to its date is empty and refused until a date or Null", async () => {
    const { wrapper, formData } = mountForm(DateAddForm);
    expect(formData.value.dueAt).toBeNull();
    await pickVariant(wrapper, "Number");
    expect(formData.value.dueAt).toBeUndefined();
    expect(fieldOf(wrapper, "Due").find("input").element.value).toBe("");
    const vm = wrapper.vm as unknown as AsFormExposed;
    expect(vm.submit()).toMatchObject({ ok: false, errors: [{ path: "dueAt" }] });
    await pickVariant(wrapper, "Null");
    expect(vm.submit()).toEqual({ ok: true, data: { dates: [], dueAt: null } });
  });
});
