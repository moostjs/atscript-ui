import { expect, it } from "vitest";
import { heldOptions, tagItem, tagItems } from "./shape";

it("the held options come in the options' order", () => {
  const options = [{ key: "1", label: "One", value: 1 }, { key: "2", label: "Two", value: 2 }, "3"];
  expect(heldOptions(options, ["3", 1])).toEqual([options[0], "3"]);
  expect(heldOptions(options, undefined)).toEqual([]);
});

it("a typed tag is a number in an array of numbers; what is none is left out", () => {
  expect(tagItem(" 7 ", { numericItems: true })).toBe(7);
  expect(tagItem(" 7 ", { numericItems: false })).toBe("7");
  expect(tagItem("7", undefined)).toBe("7");
  const typed = ["a", "", "7"].map((text) => tagItem(text, { numericItems: true }));
  expect(tagItems(typed)).toEqual([7]);
});
