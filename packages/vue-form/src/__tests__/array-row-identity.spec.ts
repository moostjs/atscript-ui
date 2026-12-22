import { enableAutoUnmount, type VueWrapper } from "@vue/test-utils";
import { nextTick } from "vue";
import { afterEach, describe, expect, it } from "vitest";
import type { AsFormExposed } from "../components/types";
import { mountForm } from "./helpers";
import { NestedRowsForm } from "./fixtures/array-forms.as";

enableAutoUnmount(afterEach);

const settle = async () => {
  await nextTick();
  await nextTick();
};

const line = (title: string, ...subs: Array<{ name: string; tags?: string[] }>) => ({
  title,
  subs: subs.map((sub) => ({ tags: [], ...sub })),
});

function mountLines(...lines: ReturnType<typeof line>[]) {
  const { wrapper, formData } = mountForm(NestedRowsForm, {
    initialValue: { lines },
    attachTo: document.body,
  });
  return { wrapper, rows: () => formData.value.lines as ReturnType<typeof line>[] };
}

/** The inputs inside the row of `lines` at `index`: its title's, then its nested rows'. */
const inputsOf = (wrapper: VueWrapper, index: number) => [
  ...wrapper
    .findAll("details[data-object-level='2']")
    [index]!.element.querySelectorAll<HTMLInputElement>("input"),
];

/** The row's own × (its first one). */
const removeLine = (wrapper: VueWrapper, index: number) =>
  wrapper
    .findAll("details[data-object-level='2']")
    [index]!.find(".as-field-remove-btn")
    .trigger("click");

const alerts = (wrapper: VueWrapper) => wrapper.findAll("[role=alert]").map((e) => e.text());

// WHY: until the next render a nested array of a later row still reads at its old path, so it
// took the length of another row's array for its own, and made new rows of its rows.
describe("the rows of a nested array when an earlier row is removed", () => {
  it("stay the same elements and keep the error a submit gave them", async () => {
    const { wrapper } = mountLines(line("A"), line("B", { name: "" }, { name: "x" }), line("C"));
    (wrapper.vm as unknown as AsFormExposed).submit();
    await settle();
    expect(alerts(wrapper)).toEqual(["Name is required"]);
    const before = inputsOf(wrapper, 1);
    expect(before.map((i) => i.value)).toEqual(["B", "", "x"]);

    await removeLine(wrapper, 0);
    await settle();
    const after = inputsOf(wrapper, 0);
    expect(after).toHaveLength(3);
    after.forEach((input, i) => expect(input).toBe(before[i]));
    expect(alerts(wrapper)).toEqual(["Name is required"]);
    expect(wrapper.emitted("change")!.map(([type]) => type)).toEqual(["array-remove"]);
  });

  it("stay the same elements two levels down, when a middle row goes", async () => {
    const { wrapper } = mountLines(
      line("A", { name: "a", tags: ["1", "2", "3"] }),
      line("B"),
      line("C", { name: "c", tags: ["4"] }, { name: "d", tags: ["5", "6"] }),
      line("D"),
    );
    await settle();
    const first = inputsOf(wrapper, 0);
    const third = inputsOf(wrapper, 2);
    expect(third.map((i) => i.value)).toEqual(["C", "c", "4", "d", "5", "6"]);

    await removeLine(wrapper, 1);
    await settle();
    inputsOf(wrapper, 0).forEach((input, i) => expect(input).toBe(first[i]));
    const after = inputsOf(wrapper, 1);
    expect(after).toHaveLength(6);
    after.forEach((input, i) => expect(input).toBe(third[i]));
  });
});

describe("rows the app changes", () => {
  it("a moved row leaves the other rows' elements in place", async () => {
    const { wrapper, rows } = mountLines(line("A"), line("B"), line("C"));
    await settle();
    const last = inputsOf(wrapper, 2)[0];
    // A and B change places
    rows().splice(1, 0, rows().splice(0, 1)[0]!);
    await settle();
    expect(rows().map((r) => r.title)).toEqual(["B", "A", "C"]);
    expect(inputsOf(wrapper, 2)[0]).toBe(last);
    expect(last!.value).toBe("C");
  });

  it("rows emptied and filled again in one go keep their elements and the focus", async () => {
    const { wrapper, rows } = mountLines(line("A"), line("B"));
    await settle();
    const [input] = inputsOf(wrapper, 1);
    input!.focus();
    rows().length = 0;
    rows().push(line("C"), line("D"));
    await settle();
    expect(inputsOf(wrapper, 1)[0]).toBe(input);
    expect(input!.value).toBe("D");
    expect(document.activeElement).toBe(input);
  });

  it("rows added while the form reports a clear are new rows", async () => {
    const { wrapper, rows } = mountLines(line("A"), line("B"));
    await wrapper.setProps({
      onChange: (type: string) => {
        if (type === "array-remove") rows().push(line("C"));
      },
    } as never);
    const old = inputsOf(wrapper, 0)[0];
    await wrapper.find(".as-array-clear-btn, .as-optional-clear").trigger("click");
    await settle();
    expect(rows().map((r) => r.title)).toEqual(["C"]);
    expect(inputsOf(wrapper, 0)[0]!.value).toBe("C");
    expect(inputsOf(wrapper, 0)[0]).not.toBe(old);
  });
});
