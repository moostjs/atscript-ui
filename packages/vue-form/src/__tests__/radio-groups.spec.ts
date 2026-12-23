import { enableAutoUnmount } from "@vue/test-utils";
import { afterEach, expect, it } from "vitest";
import { nextTick } from "vue";
import { RadioGroupsForm } from "./fixtures/radio-groups.as";
import { mountForm } from "./helpers";

enableAutoUnmount(afterEach);

function setup() {
  const { wrapper, formData } = mountForm(RadioGroupsForm, {
    initialValue: {
      rows: [{ speed: "slow" }, { speed: "fast" }, { speed: "slow" }],
      there: { speed: "slow" },
      back: { speed: "fast" },
    },
    attachTo: document.body,
  });
  return {
    wrapper,
    formData,
    /** The option each group shows as chosen. */
    shown: () =>
      wrapper
        .findAll(".as-radio-group")
        .map((g) => g.findAll<HTMLInputElement>("input").find((i) => i.element.checked))
        .map((i) => i?.element.value),
  };
}

// WHY: every radio had the field's last path segment as its name, and radios of one name are one
// group in a form: a choice in a row unchecked the one of another row.
it("the radios of rows and of nested objects are groups of their own", async () => {
  const { wrapper, shown } = setup();
  expect(shown()).toEqual(["slow", "fast", "slow", "slow", "fast"]);
  await wrapper.findAll(".as-radio-group")[1]!.find("input").setValue(true);
  expect(shown()).toEqual(["slow", "slow", "slow", "slow", "fast"]);
  const names = wrapper.findAll("input[type=radio]").map((i) => i.attributes("name"));
  expect([...new Set(names)]).toEqual([
    "rows.0.speed",
    "rows.1.speed",
    "rows.2.speed",
    "there.speed",
    "back.speed",
  ]);
});

it("the rows that move up keep their choice", async () => {
  const { wrapper, formData, shown } = setup();
  await wrapper.find(".as-field-remove-btn").trigger("click");
  await nextTick();
  expect(formData.value.rows).toEqual([{ speed: "fast" }, { speed: "slow" }]);
  expect(shown()).toEqual(["fast", "slow", "slow", "fast"]);
});

it("two forms of one type on a page do not share their groups", () => {
  const first = setup();
  const second = setup();
  expect(first.shown()).toEqual(second.shown());
  expect(first.shown()).toEqual(["slow", "fast", "slow", "slow", "fast"]);
});
