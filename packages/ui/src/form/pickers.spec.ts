import { describe, expect, it } from "vitest";
import { addTag, keyInTags, matchingOptions, moveInList } from "./pickers";

describe("moveInList", () => {
  it("moves by one and to the ends, and stops there", () => {
    expect(moveInList("ArrowDown", 0, 3)).toBe(1);
    expect(moveInList("ArrowDown", 2, 3)).toBe(2);
    expect(moveInList("ArrowUp", 1, 3)).toBe(0);
    expect(moveInList("ArrowUp", 0, 3)).toBe(0);
    expect(moveInList("ArrowDown", -1, 3)).toBe(0);
    expect(moveInList("ArrowUp", -1, 3)).toBe(2);
    expect(moveInList("Home", 2, 3)).toBe(0);
    expect(moveInList("End", 0, 3)).toBe(2);
  });

  it("knows no other key, and no empty list", () => {
    expect(moveInList("a", 0, 3)).toBeUndefined();
    expect(moveInList("ArrowDown", -1, 0)).toBeUndefined();
  });
});

describe("matchingOptions", () => {
  const options = [{ key: "zrh", label: "Zürich" }, { key: "gva", label: "Genève" }, "Bern"];

  it("finds a part of a label, whatever the case and the accents", () => {
    expect(matchingOptions(options, "ZUR")).toEqual([options[0]]);
    expect(matchingOptions(options, "nève")).toEqual([options[1]]);
    expect(matchingOptions(options, "ern")).toEqual(["Bern"]);
    expect(matchingOptions(options, "x")).toEqual([]);
  });

  it("keeps the list for an empty text", () => {
    expect(matchingOptions(options, "")).toBe(options);
  });
});

describe("addTag", () => {
  it("adds the trimmed text, a number to an array of numbers", () => {
    expect(addTag(["a"], " b ", undefined)).toEqual(["a", "b"]);
    expect(addTag([1], "2", { numericItems: true, uniqueItems: false })).toEqual([1, 2]);
  });

  it("leaves out a text that is no item", () => {
    expect(addTag(["a"], "  ", undefined)).toEqual(["a"]);
    expect(addTag([1], "x", { numericItems: true, uniqueItems: false })).toEqual([1]);
  });

  it("refuses an item twice only when the array holds each once", () => {
    expect(addTag(["a"], "a", undefined)).toEqual(["a", "a"]);
    expect(addTag(["a"], "a", { numericItems: false, uniqueItems: true })).toBeUndefined();
  });
});

describe("keyInTags", () => {
  const at = (marked: number | undefined, count = 3, atStart = true) => ({
    marked,
    count,
    atStart,
  });

  it("Backspace marks the last tag, then removes it", () => {
    expect(keyInTags("Backspace", at(undefined))).toEqual({ marked: 2, handled: true });
    expect(keyInTags("Backspace", at(2))).toEqual({ marked: 1, remove: 2, handled: true });
    expect(keyInTags("Delete", at(0))).toEqual({ marked: 0, remove: 0, handled: true });
    expect(keyInTags("Backspace", at(0, 1))).toEqual({
      marked: undefined,
      remove: 0,
      handled: true,
    });
  });

  it("the arrows, Home and End move the mark; right of the last tag is the text", () => {
    expect(keyInTags("ArrowLeft", at(undefined)).marked).toBe(2);
    expect(keyInTags("ArrowLeft", at(1)).marked).toBe(0);
    expect(keyInTags("ArrowRight", at(0)).marked).toBe(1);
    expect(keyInTags("ArrowRight", at(2))).toEqual({ marked: undefined, handled: true });
    expect(keyInTags("ArrowRight", at(undefined)).handled).toBe(false);
    expect(keyInTags("Home", at(2)).marked).toBe(0);
    expect(keyInTags("End", at(0)).marked).toBe(2);
    expect(keyInTags("ArrowRight", { ...at(undefined), rtl: true }).marked).toBe(2);
  });

  it("leaves the text its keys: a caret inside it, and any other key", () => {
    expect(keyInTags("Backspace", at(undefined, 3, false))).toEqual({
      marked: undefined,
      handled: false,
    });
    expect(keyInTags("a", at(1))).toEqual({ marked: undefined, handled: false });
    expect(keyInTags("Backspace", at(undefined, 0))).toEqual({ marked: undefined, handled: false });
  });
});
