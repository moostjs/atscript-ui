import { optLabel } from "../value-help/resolve-options";
import { tagItem, tagItems } from "./shape";
import type { FormArrayFieldDef, TFormEntryOptions } from "./types";

/**
 * Where a key moves the mark in a list of `count` options, from the one at `at`: the arrows by
 * one, Home and End to the ends, and it stops there; with none marked (`-1`) ArrowUp goes to the
 * last. `undefined` for a key that does not move it.
 */
export function moveInList(key: string, at: number, count: number): number | undefined {
  const last = count - 1;
  if (last < 0) return undefined;
  switch (key) {
    case "ArrowDown":
      return Math.min(at + 1, last);
    case "ArrowUp":
      return at < 0 ? last : Math.max(at - 1, 0);
    case "Home":
      return 0;
    case "End":
      return last;
    default:
      return undefined;
  }
}

const bare = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase();

/** The options whose label contains `text`, whatever the case and the accents; all for `""`. */
export function matchingOptions(
  options: readonly TFormEntryOptions[],
  text: string,
): readonly TFormEntryOptions[] {
  if (text === "") return options;
  const wanted = bare(text);
  return options.filter((option) => bare(optLabel(option)).includes(wanted));
}

type TagsField = Pick<FormArrayFieldDef, "numericItems" | "uniqueItems">;

/**
 * `items` with a typed tag at the end (`tagItem`); as they are for a text that is none.
 * `undefined` when `field` takes each item once and has this one.
 */
export function addTag(
  items: readonly (string | number)[],
  text: string,
  field: TagsField | undefined,
): (string | number)[] | undefined {
  const item = tagItem(text, field);
  if (field?.uniqueItems && items.includes(item)) return undefined;
  return tagItems([...items, item]);
}

/** What a key does among the tags of a tags input, see {@link keyInTags}. */
export interface TagsKey {
  /** The tag marked now. */
  marked: number | undefined;
  /** The tag to remove. */
  remove?: number;
  /** The key is used up: the text input must not get it. */
  handled: boolean;
}

/**
 * A key pressed in the text input behind `count` tags, `marked` the marked one. With the caret at
 * the start of the text (`atStart`), Backspace and the left arrow mark the last tag, the arrows, Home and
 * End move the mark, Backspace and Delete remove the marked tag. Any other key unmarks it. In a
 * right-to-left text (`rtl`) the arrows are swapped.
 */
export function keyInTags(
  key: string,
  at: { marked: number | undefined; count: number; atStart: boolean; rtl?: boolean },
): TagsKey {
  const { marked, count, atStart, rtl = false } = at;
  const last = count - 1;
  const stay: TagsKey = { marked, handled: false };
  if (count === 0) return { marked: undefined, handled: false };
  switch (key) {
    case "Backspace":
    case "Delete":
      if (!atStart) return stay;
      if (marked !== undefined) {
        const next = marked === last ? last - 1 : marked;
        return { marked: next < 0 ? undefined : next, remove: marked, handled: true };
      }
      return key === "Backspace" ? { marked: last, handled: true } : stay;
    case "ArrowLeft":
    case "ArrowRight":
    case "Home":
    case "End": {
      if (!atStart) return stay;
      const forward = key === (rtl ? "ArrowLeft" : "ArrowRight");
      if (marked === undefined) return forward ? stay : { marked: last, handled: true };
      if (forward && marked === last) return { marked: undefined, handled: true };
      const by = key === "Home" || key === "End" ? key : forward ? "ArrowDown" : "ArrowUp";
      return { marked: moveInList(by, marked, count), handled: true };
    }
    case "ArrowUp":
    case "ArrowDown":
      return { marked, handled: marked !== undefined };
    default:
      return { marked: undefined, handled: false };
  }
}
