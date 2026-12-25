import { describe, expect, it } from "vitest";
import { nextTick } from "vue";
import type { AsFormExposed } from "../components/types";
import { fieldOf, mountForm, pickVariant } from "./helpers";
import {
  DateAddForm,
  NewEventForm,
  NewRangeForm,
  TextDateForm,
} from "./fixtures/date-input-forms.as";

describe("a required timestamp in a new form (since 0.1.209)", () => {
  // WHY: it started at 0 — 1 January 1970, which the date input shows as empty — and a submit
  // sent that without a date picked.
  it("starts unset, is marked and refuses a submit until a date is picked; so does a plain number", async () => {
    const { wrapper, formData } = mountForm(NewEventForm);
    await nextTick();
    expect(formData.value).toStrictEqual({});
    const starts = fieldOf(wrapper, "Starts");
    const input = starts.find<HTMLInputElement>("input");
    expect(input.element.value).toBe("");
    expect(starts.classes()).toContain("required");
    expect(input.attributes("aria-required")).toBe("true");

    const vm = wrapper.vm as unknown as AsFormExposed;
    expect(vm.submit()).toMatchObject({
      ok: false,
      errors: [{ path: "startsAt" }, { path: "seats" }],
    });
    expect(wrapper.emitted("submit")).toBeUndefined();

    await input.setValue("2026-12-04T09:30");
    await fieldOf(wrapper, "Seats").find("input").setValue("0");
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

describe("text dates in a form (since 0.1.211)", () => {
  // WHY: `string.date` / `string.isoDate` rendered as plain text boxes; a declared datetime input
  // on text committed the zone-less `2026-12-04T09:30`, which `string.isoDate` refuses.
  it("render date pickers, start unset and refused, and submit a day and an ISO instant", async () => {
    const { wrapper, formData } = mountForm(TextDateForm);
    await nextTick();
    expect(formData.value).toStrictEqual({});
    const due = fieldOf(wrapper, "Due").find<HTMLInputElement>("input");
    const reviewed = fieldOf(wrapper, "Reviewed").find<HTMLInputElement>("input");
    expect(due.attributes("type")).toBe("date");
    expect(reviewed.attributes("type")).toBe("datetime-local");

    const vm = wrapper.vm as unknown as AsFormExposed;
    const refused = vm.submit();
    expect(refused).toMatchObject({ ok: false });
    expect(refused.ok ? [] : refused.errors.map((e) => e.path).toSorted()).toEqual([
      "dueOn",
      "reviewedAt",
    ]);

    await due.setValue("2026-12-04");
    await reviewed.setValue("2026-12-04T09:30");
    const at = new Date(2026, 11, 4, 9, 30).toISOString();
    expect(vm.submit()).toEqual({ ok: true, data: { dueOn: "2026-12-04", reviewedAt: at } });
    expect(reviewed.element.value).toBe("2026-12-04T09:30");
  });
});

describe("a required pair of dates in a new form (since 0.1.211)", () => {
  // WHY: its positions started at 0 — 1 January 1970, which the inputs show as empty — and a
  // submit sent that pair without a date picked.
  it("shows two empty inputs and refuses a submit until both are picked", async () => {
    const { wrapper, formData } = mountForm(NewRangeForm);
    await nextTick();
    expect(formData.value.period).toStrictEqual([undefined, undefined]);
    const inputs = wrapper.findAll<HTMLInputElement>("input");
    expect(inputs).toHaveLength(2);
    expect(inputs.map((i) => i.element.value)).toEqual(["", ""]);

    const vm = wrapper.vm as unknown as AsFormExposed;
    expect(vm.submit()).toMatchObject({ ok: false });
    await inputs[0]!.setValue("2026-12-04T09:30");
    expect(vm.submit()).toMatchObject({ ok: false });
    await inputs[1]!.setValue("2026-12-05T09:30");
    const period = [new Date(2026, 11, 4, 9, 30).getTime(), new Date(2026, 11, 5, 9, 30).getTime()];
    expect(vm.submit()).toEqual({ ok: true, data: { period } });
  });
});
