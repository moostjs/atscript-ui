import { describe, expect, it } from "vitest";
import { parseSearch, stringifySearch } from "./search-string";

describe("parseSearch / stringifySearch", () => {
  it("keeps an address legible: only what it cannot hold is encoded", () => {
    const search = "?$sort=-name&total>=5&status=active,blocked&q=a+b&flag";
    expect(parseSearch(search)).toEqual({
      $sort: "-name",
      "total>": "5",
      status: "active,blocked",
      q: "a b",
      flag: null,
    });
    expect(stringifySearch(parseSearch(search))).toBe(
      "?$sort=-name&total%3E=5&status=active,blocked&q=a+b&flag",
    );
  });

  it("gives back what is special in an address, and a key given twice", () => {
    const query = { "a=b": "1&2", c: "x+y #z", d: ["1", null, "ü|{}^`[]"], e: "" };
    expect(parseSearch(stringifySearch(query))).toEqual(query);
    expect(stringifySearch({})).toBe("");
    expect(parseSearch("")).toEqual({});
  });

  it("takes a broken escape as it is", () => {
    expect(parseSearch("?q=50%")).toEqual({ q: "50%" });
  });
});
