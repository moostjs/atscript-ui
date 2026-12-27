import { describe, expect, it } from "vitest";
import { createKeepSame } from "./same";

interface Item {
  key: string;
  text: string;
  path?: string[];
}
const keyOf = ({ key }: Item) => key;

describe("createKeepSame", () => {
  it("an item that says the same is the one before, wherever it stands; so is the list", () => {
    const keep = createKeepSame(keyOf);
    const [a, b] = keep([
      { key: "a", text: "1" },
      { key: "b", text: "2" },
    ]);
    const next = keep([
      { key: "new", text: "0" },
      { key: "b", text: "2" },
      { key: "a", text: "changed" },
    ]);
    expect(next[1]).toBe(b);
    expect(next[2]).toEqual({ key: "a", text: "changed" });
    expect(next[2]).not.toBe(a);
    expect(keep(next.map((item) => ({ ...item })))).toBe(next);
    // One less is another list.
    expect(keep([{ ...next[0]! }])).toEqual([next[0]]);
  });

  it("a part made anew counts as another one, unless it is compared", () => {
    const list = (): Item[] => [{ key: "a", text: "1", path: ["x"] }];
    const plain = createKeepSame(keyOf);
    expect(plain(list())).not.toBe(plain(list()));
    const compared = createKeepSame(keyOf, { same: { path: (a, b) => a?.[0] === b?.[0] } });
    expect(compared(list())).toBe(compared(list()));
    // A property more or less.
    expect(compared([{ key: "a", text: "1" }])[0]).toEqual({ key: "a", text: "1" });
  });
});
