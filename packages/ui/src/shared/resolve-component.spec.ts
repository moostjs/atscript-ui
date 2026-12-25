import { afterEach, describe, expect, it, vi } from "vitest";
import { resolveComponent } from "./resolve-component";

describe("resolveComponent (since 0.1.208)", () => {
  const maps = {
    components: { stars: "Stars" },
    types: { text: "Text", ref: "Ref", tags: "Tags" },
  };
  afterEach(() => vi.restoreAllMocks());

  it("the named component, else the custom type's, else the type's; none without any", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(resolveComponent({ component: "stars", type: "text" }, maps)).toBe("Stars");
    expect(resolveComponent({ customType: "tags", type: "array" }, maps)).toBe("Tags");
    expect(resolveComponent({ customType: "nope", type: "text" }, maps)).toBe("Text");
    expect(resolveComponent({ type: "object" }, maps)).toBeUndefined();
    expect(resolveComponent({ component: "stars", type: "text" }, {})).toBeUndefined();
  });

  // WHY: a name the map lacks fell through silently — a typo in `@ui.form.component` /
  // `@ui.table.component` rendered the type's component with no hint.
  it("a named component the map lacks falls through to the type's, warning once per name", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(resolveComponent({ component: "missing", type: "text" }, maps)).toBe("Text");
    expect(resolveComponent({ component: "missing", type: "ref" }, maps)).toBe("Ref");
    expect(resolveComponent({ component: "absent", type: "text" }, maps)).toBe("Text");
    expect(warn.mock.calls.map((c) => c[0])).toEqual([
      `[atscript-ui] component "missing" is not in the components map — rendering the type's component`,
      `[atscript-ui] component "absent" is not in the components map — rendering the type's component`,
    ]);
  });
});
