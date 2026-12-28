import { afterEach, describe, expect, it, vi } from "vitest";
import { nextTick, ref, shallowRef } from "vue";
import { flushPromises, mockColumn, startTableState } from "../__tests__/table-helpers";
import { createFilterBar, createFilterFold } from "./filter-bar";

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

/** A screen that can be turned. */
function screen(isNarrow: boolean) {
  const query = Object.assign(new EventTarget(), { matches: isNarrow });
  vi.stubGlobal("matchMedia", () => query);
  return (next: boolean) => {
    query.matches = next;
    query.dispatchEvent(new Event("change"));
  };
}
function setup(isNarrow: boolean, given?: boolean) {
  const turn = screen(isNarrow);
  document.body.innerHTML = "<button></button><div><input></div>";
  const folded = ref(given);
  const onChange = vi.fn();
  const unit = createFilterFold({
    folded: () => folded.value,
    onChange,
    button: shallowRef(document.querySelector("button")),
    fields: shallowRef(document.querySelector("div")),
  });
  return { ...unit, start: () => unit.start(), turn, folded, onChange };
}

describe("folding", () => {
  it("starts folded on a narrow screen and open on a wide one; before that the styles decide", () => {
    for (const [isNarrow, expected] of [
      [true, "folded"],
      [false, "open"],
    ] as const) {
      const { fold, start } = setup(isNarrow);
      expect(fold.value).toBe("auto");
      const stop = start();
      expect(fold.value).toBe(expected);
      stop();
    }
  });

  it("the choice of the user counts for the width they made it at", () => {
    const { fold, start, toggle, turn, onChange } = setup(true);
    start();
    toggle();
    expect(fold.value).toBe("open");
    expect(onChange).toHaveBeenLastCalledWith(false);
    turn(false);
    expect(fold.value).toBe("open");
    toggle();
    expect(fold.value).toBe("folded");
    turn(true);
    expect(fold.value).toBe("open");
  });

  it("held by the page: the button only asks, and no width changes it", () => {
    const { fold, start, toggle, turn, folded, onChange } = setup(true, false);
    expect(fold.value).toBe("open");
    start();
    toggle();
    expect(onChange).toHaveBeenCalledWith(true);
    expect(fold.value).toBe("open");
    folded.value = true;
    turn(false);
    expect(fold.value).toBe("folded");
  });

  it("a focus in the fields goes to the button, one elsewhere stays", () => {
    const { start, folded } = setup(false, false);
    start();
    document.querySelector("input")!.focus();
    folded.value = true;
    expect(document.activeElement).toBe(document.querySelector("button"));
  });
});

it("a field that filters and has no input gets one while it does, with `withActive`", async () => {
  const { state } = startTableState({ columns: ["a", "b", "c"].map((path) => mockColumn(path)) });
  await nextTick();
  await flushPromises();
  const paths = (withActive: boolean) => {
    const bar = createFilterBar(state, {
      fields: () => ["a"],
      maxVisible: () => undefined,
      withActive: () => withActive,
    });
    return bar.visible.value.map(({ path }) => path);
  };
  state.setFieldFilter("c", [{ type: "eq", value: ["x"] }]);
  expect([paths(false), paths(true)]).toEqual([["a"], ["a", "c"]]);
  state.removeFieldFilter("c");
  expect(paths(true)).toEqual(["a"]);
});
