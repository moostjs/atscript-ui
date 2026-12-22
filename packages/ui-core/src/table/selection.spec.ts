import { describe, expect, it } from "vitest";
import { toSelectAllState } from "./selection";

describe("toSelectAllState", () => {
  it("the header tri-state never reads `none` in query mode", () => {
    expect(toSelectAllState(0, 3, true)).toBe("some");
    expect(toSelectAllState(3, 3, true)).toBe("all");
    expect(toSelectAllState(0, 3)).toBe("none");
  });
});
