import { describe, expect, it } from "vite-plus/test";
import { nextTick } from "vue";
import { arrayType, mountForm as mountAnyForm, objectType, stringProp } from "./helpers";

// These tests pin the technical (tri-state) optional machinery — "Not set", the
// unset ×, the held editor — which stays supported (since 0.1.205 the default is
// business).
const mountForm: typeof mountAnyForm = (type, opts) =>
  mountAnyForm(type, { optionalMode: "technical", ...opts });

// A disabled or read-only optional field showed a clickable unset ×: the shell
// passed `disabled` nowhere and ignored `readonly`. No × unsets or removes such
// a field now — in its label row, an object's or array's heading, or an array
// item's label row.

describe("disabled / read-only fields show no unset or remove ×", () => {
  it("only the editable optional field has one", async () => {
    const { LockedOptionals } = await import("./fixtures/field-annotations.as");
    const { wrapper } = mountForm(LockedOptionals, {
      initialValue: {
        note: "n",
        code: "c",
        flag: true,
        address: { street: "Main" },
        billing: { city: "Oslo" },
        tags: [],
        open: "o",
      },
    });
    await nextTick();
    const buttons = wrapper.findAll("button.as-field-remove-btn");
    expect(buttons).toHaveLength(1);
    const owner = buttons[0]!.element.closest(".as-default-field")!;
    expect(owner.querySelector(".as-field-label")!.textContent!.trim()).toBe("Open");
  });

  // WHY: a business optional field (the default since 0.1.205) has no unset × at all, editable or not.
  it("a business form shows no unset × on any optional scalar", async () => {
    const { LockedOptionals } = await import("./fixtures/field-annotations.as");
    const { wrapper } = mountAnyForm(LockedOptionals, {
      initialValue: { note: "n", code: "c", flag: true, open: "o" },
    });
    await nextTick();
    expect(wrapper.findAll(".as-field-header-row button.as-field-remove-btn")).toHaveLength(0);
    expect(wrapper.findAll(".as-checkbox-row button.as-field-remove-btn")).toHaveLength(0);
  });

  it("a disabled or read-only array item has no remove ×", async () => {
    const type = objectType({
      locked: arrayType(stringProp({ "ui.form.disabled": true })),
      fixed: arrayType(stringProp({ "meta.readonly": true })),
      open: arrayType(stringProp()),
    });
    const { wrapper } = mountForm(type, {
      initialValue: { locked: ["a"], fixed: ["b"], open: ["c", "d"] },
    });
    await nextTick();
    const values = wrapper.findAll<HTMLInputElement>("input").map((i) => i.element.value);
    expect(values).toEqual(["a", "b", "c", "d"]);
    // The two items of `open` only.
    expect(wrapper.findAll("button.as-field-remove-btn")).toHaveLength(2);
  });
});
