import { expect, it } from "vitest";
import { tabOfKey } from "./tab-of-key";

it("cmd or ctrl and a digit ask for a tab that can be shown", () => {
  const tabs = ["one", "two"] as const;
  const ask = (init: Partial<KeyboardEvent>, no?: string) =>
    tabOfKey(init as KeyboardEvent, tabs, (tab) => tab !== no);
  expect(ask({ key: "2", metaKey: true })).toBe("two");
  expect(ask({ key: "1", ctrlKey: true })).toBe("one");
  expect(ask({ key: "1" })).toBeUndefined();
  expect(ask({ key: "3", metaKey: true })).toBeUndefined();
  expect(ask({ key: "a", metaKey: true })).toBeUndefined();
  expect(ask({ key: "2", metaKey: true }, "two")).toBeUndefined();
});
