import { getUiTexts, type ColumnDef } from "@atscript/ui";
import type { ColumnFilterType, FilterCondition } from "@atscript/ui-table";
import { describe, expect, it } from "vitest";
import { ref } from "vue";
import { createFilterInput } from "./filter-input";
import { formatColumn, mockColumn } from "../__tests__/table-helpers";

function setup(
  filterType: ColumnFilterType,
  condition: FilterCondition,
  over: Partial<ColumnDef> = {},
) {
  const current = ref(condition);
  const input = createFilterInput({
    column: () => mockColumn("x", over),
    condition: () => current.value,
    filterType: () => filterType,
    onChange: (next) => (current.value = next),
    t: getUiTexts().t,
  });
  return { input, current };
}

describe("createFilterInput", () => {
  it("keeps a number half typed in its box, until the value is another one", () => {
    const { input, current } = setup("number", { type: "gt", value: [] }, { type: "number" });
    input.type(0, "-");
    expect(current.value.value[0]).toBe("");
    expect(input.boxText(0)).toBe("-");
    input.type(0, "-5");
    expect(current.value.value).toEqual([-5]);
    current.value = { type: "gt", value: [7] };
    expect(input.boxText(0)).toBe("7");
  });

  it("a reference to a numeric key filters by nothing for a text that is no number", () => {
    const column = { type: "ref", valueKind: "integer" } as const;
    const { input, current } = setup("ref", { type: "eq", value: [] }, column);
    input.type(0, "Customer 008");
    expect(current.value.value[0]).toBe("");
    expect(input.boxText(0)).toBe("Customer 008");
    input.type(0, "8");
    expect(current.value.value).toEqual([8]);
  });

  // WHY: any text went to the server, which refuses `Ann` against a UUID, and the table was an error.
  it.each([
    ["id", "text", "5a1ad000-0000-4000-8000-000000000001"],
    ["owner", "ref", "5a1ad000-0000-4000-8000-000000000001"],
    ["address", "text", "10.0.0.1"],
  ] as const)("`%s` (%s) filters by a whole value alone, and by any piece", (path, kind, whole) => {
    const { format } = formatColumn(path);
    const { input, current } = setup(kind, { type: "eq", value: [] }, { type: kind, format });
    input.type(0, whole.slice(0, 6));
    expect(current.value.value[0]).toBe("");
    expect(input.boxText(0)).toBe(whole.slice(0, 6));
    input.type(0, ` ${whole}`);
    expect(current.value.value).toEqual([whole]);
    current.value = { type: "contains", value: [] };
    input.type(0, "Ann");
    expect(current.value.value).toEqual(["Ann"]);
  });

  it("the time toggle pads days to midnight and cuts minutes back, and leaves tokens", () => {
    const { input, current } = setup("datetime", { type: "bw", value: ["2026-01-02", "today"] });
    expect(input.temporalInputType.value).toBe("date");
    input.toggleTime();
    expect(input.temporalInputType.value).toBe("datetime-local");
    expect(current.value.value).toEqual(["2026-01-02T00:00", "today"]);
    input.toggleTime();
    expect(current.value.value).toEqual(["2026-01-02", "today"]);
  });

  it("the time is on for a value that has one", () => {
    const value = ["2026-01-02T10:30"];
    expect(setup("datetime", { type: "gt", value }).input.timeOn.value).toBe(true);
    expect(setup("date", { type: "gt", value }).input.timeOn.value).toBe(false);
  });

  it("offers yes and no for a boolean", () => {
    const { input, current } = setup("boolean", { type: "eq", value: [] }, { type: "boolean" });
    expect(input.boolOptions.value.map((o) => o.key)).toEqual(["true", "false"]);
    input.selectBool("false");
    expect(current.value.value).toEqual([false]);
  });

  it.each([
    ["integer", { type: "number", step: "1" }],
    ["decimal", { type: "number", step: "any" }],
    ["long", { type: "text" }],
  ] as const)("the box of a %s", (valueKind, attrs) => {
    const { input } = setup("number", { type: "eq", value: [] }, { type: "number", valueKind });
    expect(input.inputAttrs.value).toEqual(attrs);
  });

  it("knows the conditions without a value and with two", () => {
    expect(setup("text", { type: "null", value: [] }).input.needsInput.value).toBe(false);
    expect(setup("number", { type: "bw", value: [] }).input.isBetween.value).toBe(true);
  });
});
