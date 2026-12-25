import { afterEach, describe, expect, it, vi } from "vitest";
import { readNumberText, selectAll, selectOnFocus } from "./typed-number";

describe("readNumberText", () => {
  const en = { decimal: ".", group: "," };
  const read = (text: string, separators = en) => {
    const n = readNumberText(text, separators);
    return n && `${n.sign}${n.integer}${n.decimal === undefined ? "" : `.${n.decimal}`}`;
  };

  it("reads the locale's format, and a foreign one that has only one reading", () => {
    expect(read("1,234,567.8")).toBe("1234567.8");
    expect(read("12,34,567.8")).toBe("1234567.8");
    expect(read("1.234.567,8")).toBe("1234567.8");
    expect(read("1234,567")).toBe("1234.567");
    expect(read("1,234")).toBe("1234");
    expect(read("1,234", { decimal: ",", group: "." })).toBe("1.234");
    expect(read("1 234,5", { decimal: ",", group: "\u202f" })).toBe("1234.5");
    expect(read("1\u2019234.50", { decimal: ".", group: "\u2019" })).toBe("1234.50");
    expect(read("\u22125")).toBe("-5");
    expect(read("$ 13.75")).toBe("13.75");
    expect(read("EUR 13.75")).toBe("13.75");
    expect(read("")).toBe("");
  });

  it("refuses what it would have to guess", () => {
    for (const text of [
      "1.2.3",
      "1,23,4.5",
      "12-34",
      "5k",
      "1e5",
      "Rs.500",
      "abc",
      "1.234,567.8",
    ]) {
      expect(read(text)).toBeNull();
    }
  });
});

// happy-dom moves no caret: a test puts the selection where the browser would. What a browser
// does with a click is in tests/e2e/f-actions-mutating/section-52-click-into-a-number.spec.ts.
describe("selectOnFocus", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  function focused(value = "1234") {
    const el = document.createElement("input");
    el.value = value;
    document.body.append(el);
    el.addEventListener("focus", selectOnFocus);
    el.focus();
    const selection = () => [el.selectionStart, el.selectionEnd];
    const mouse = (type: string, button = 0) => {
      const event = new MouseEvent(type, { bubbles: true, cancelable: true, button });
      el.dispatchEvent(event);
      return event.defaultPrevented;
    };
    /** A click that leaves `start` to `end` selected; whether the browser was kept from its part. */
    const click = (start: number, end = start) => {
      mouse("mousedown");
      el.setSelectionRange(start, end);
      return mouse("mouseup");
    };
    return { el, selection, mouse, click };
  }

  it("selects the text, and again at the first click only", () => {
    const { selection, click } = focused();
    expect(selection()).toEqual([0, 4]);
    expect(click(2)).toBe(true);
    expect(selection()).toEqual([0, 4]);
    expect(click(2)).toBe(false);
    expect(selection()).toEqual([2, 2]);
  });

  // WHY: a browser drops the selection only after `mouseup` and `click`, so it still is whole there.
  // Set again, a touch browser takes the next tap for the first one into it, and keeps it once more.
  it("keeps the browser from dropping a selection that is still whole, and does not set it again", () => {
    const { el, click } = focused();
    const select = vi.spyOn(el, "select");
    expect(click(0, 4)).toBe(true);
    expect(select).not.toHaveBeenCalled();
  });

  it("a drag keeps the part it selected, and the clicks after it place the cursor", () => {
    const { selection, click } = focused();
    expect(click(1, 3)).toBe(false);
    expect(selection()).toEqual([1, 3]);
    expect(click(2)).toBe(false);
  });

  // WHY: Chromium on Windows and Linux drags a selected text away, where a press should select a part.
  describe("focused by a mouse press", () => {
    function pressed(firesTouchEvents = false) {
      const field = focused();
      const { el } = field;
      el.blur();
      el.setSelectionRange(0, 0);
      const matches = vi.spyOn(el, "matches").mockImplementation((s) => s === ":active");
      vi.stubGlobal("event", { sourceCapabilities: { firesTouchEvents } });
      el.focus();
      vi.unstubAllGlobals();
      matches.mockRestore();
      return field;
    }

    it("selects at the release", () => {
      const { selection, mouse, click } = pressed();
      expect(selection()).toEqual([0, 0]);
      expect(mouse("mouseup")).toBe(true);
      expect(selection()).toEqual([0, 4]);
      expect(click(2)).toBe(false);
      expect(selection()).toEqual([2, 2]);
    });

    it("selects at once when a finger taps", () => {
      expect(pressed(true).selection()).toEqual([0, 4]);
    });

    it("keeps the part a drag selected", () => {
      const { el, selection, mouse } = pressed();
      el.setSelectionRange(0, 2);
      expect(mouse("mouseup")).toBe(false);
      expect(selection()).toEqual([0, 2]);
    });

    it("selects before the menu of the right button opens", () => {
      const { selection, mouse, click } = pressed();
      expect(mouse("contextmenu", 2)).toBe(false);
      expect(selection()).toEqual([0, 4]);
      expect(click(2)).toBe(true);
    });
  });

  it("a drag released outside counts as the first click", () => {
    const { el, mouse, click } = focused();
    mouse("mousedown");
    el.setSelectionRange(0, 2);
    expect(click(3)).toBe(false);
  });

  it("a key or a change ends the waiting", () => {
    for (const event of [new KeyboardEvent("keydown", { key: "Home" }), new Event("input")]) {
      const { el, click } = focused();
      el.dispatchEvent(event);
      expect(click(2)).toBe(false);
    }
  });

  it("the other mouse buttons do not count", () => {
    const { mouse, click } = focused();
    expect(mouse("mouseup", 2)).toBe(false);
    expect(click(2)).toBe(true);
  });

  it("waits for one click after each focus, however many there were", () => {
    const { el, click } = focused();
    for (let time = 0; time < 3; time++) {
      el.blur();
      expect(click(2)).toBe(false);
      el.focus();
      selectAll(el);
    }
    expect(click(2)).toBe(true);
    expect(click(2)).toBe(false);
  });
});
