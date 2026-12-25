import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import {
  AsLocaleProvider,
  createAsFormDef,
  AsForm,
  useAsNumberInput,
  useAsTextInput,
} from "../index";
import { ProfileForm, SeatForm, TwoFieldsForm } from "./fixtures/forms.as";
import { renderForm, submit, types } from "./form-helpers";
import { control, field, input, press, render, settle, type } from "./helpers";

/** Composes `text` in an element as an input method does; the caller ends the composition. */
function compose(element: HTMLInputElement, text: string) {
  element.focus();
  element.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true }));
  for (let end = 1; end <= text.length; end++) {
    input(element, text.slice(0, end), { isComposing: true });
  }
}
function endComposition(element: HTMLInputElement) {
  element.dispatchEvent(
    new CompositionEvent("compositionend", { bubbles: true, data: element.value }),
  );
}

describe("an input method", () => {
  it("composes a text in peace: the form gets it once it is composed", async () => {
    const { container, data } = await renderForm(TwoFieldsForm);
    const first = control(container, "First");
    compose(first, "nih");
    await settle();
    expect(first.value).toBe("nih");
    expect(data.first).toBe("");
    first.value = "日";
    endComposition(first);
    await settle();
    expect(data.first).toBe("日");
    expect(first.value).toBe("日");
  });

  it("composes digits in a number and a decimal", async () => {
    const { container, data } = await renderForm(SeatForm);
    const seats = control(container, "Seats");
    compose(seats, "12");
    await settle();
    expect([seats.value, data.seats]).toEqual(["12", undefined]);
    endComposition(seats);
    await settle();
    expect(data.seats).toBe(12);
    const price = control(container, "Price");
    compose(price, "34");
    await settle();
    expect(price.value).toBe("34");
    endComposition(price);
    await settle();
    expect(Number(data.price)).toBe(34);
  });
});

describe("a number", () => {
  it("keeps what is typed on the way to it", async () => {
    const { container, data } = await renderForm(SeatForm);
    const seats = control(container, "Seats");
    for (const [text, value] of [
      ["1", 1],
      ["1.", 1],
      ["1.5", 1.5],
    ] as const) {
      await type(seats, text);
      expect([seats.value, data.seats]).toEqual([text, value]);
    }
    seats.blur();
    await settle();
    expect(seats.value).toBe("1.5");
  });

  it("reads each of two keys pressed before a render", async () => {
    const { container, data } = await renderForm(SeatForm, { seats: 5 });
    const seats = control(container, "Seats");
    seats.focus();
    press(seats, "ArrowUp");
    press(seats, "ArrowUp");
    expect(data.seats).toBe(7);
    await settle();
    expect(seats.value).toBe("7");
  });

  it("shows the value of a parent that refuses a change", async () => {
    const seen = vi.fn();
    function Even() {
      const [value, setValue] = useState<number | undefined>(2);
      const { inputProps } = useAsNumberInput<number>({
        value,
        onChange: (next) => {
          seen(next);
          if ((next ?? 0) % 2 === 0) setValue(next);
        },
      });
      return <input {...inputProps} />;
    }
    const { container } = await render(<Even />);
    const element = container.querySelector("input")!;
    element.focus();
    press(element, "ArrowUp");
    await settle();
    expect(seen).toHaveBeenLastCalledWith(3);
    await type(element, "4");
    expect(element.value).toBe("4");
  });

  it("is written as the locale of the app does, also after a switch", async () => {
    const { def, formData } = createAsFormDef(SeatForm);
    Object.assign(formData.value as object, { seats: 1234.5, price: "1234.50" });
    const page = (locale: string) => (
      <AsLocaleProvider locale={locale}>
        <AsForm def={def} formData={formData} types={types} />
      </AsLocaleProvider>
    );
    const { container, rerender } = await render(page("de"));
    expect(control(container, "Seats").value).toBe("1234,5");
    expect(field(container, "Price").querySelector(".as-decimal-sep")!.textContent).toBe(",");
    await rerender(page("en"));
    expect(control(container, "Seats").value).toBe("1234.5");
    expect(control(container, "Price").value).toBe("1,234");
  });
});

describe("a decimal", () => {
  it("goes on in the decimals after a typed separator", async () => {
    const { container, data } = await renderForm(SeatForm);
    const [whole, decimals] = field(container, "Price").querySelectorAll("input");
    await type(whole!, "12");
    await type(whole!, "12.");
    expect(document.activeElement).toBe(decimals);
    await type(decimals!, "50");
    expect(data.price).toBe("12.50");
  });
});

describe("the default inputs", () => {
  it("show a value without an option as empty, not as the first option", async () => {
    const { container } = await renderForm(ProfileForm, { plan: "gone" });
    const plan = control(container, "Plan", "select");
    expect(plan.selectedIndex).toBe(-1);
  });

  it("show a read-only field as text that cannot be changed", async () => {
    const { container } = await renderForm(ProfileForm, { fixed: "stone" });
    const fixed = control(container, "Fixed");
    expect([fixed.value, fixed.readOnly]).toEqual(["stone", true]);
  });

  it("empty an optional field to undefined, a required one to an empty text", async () => {
    const { container, data } = await renderForm(ProfileForm, { name: "a", about: "b", weight: 3 });
    await type(control(container, "Name"), "");
    await type(control(container, "About you"), "");
    await type(control(container, "Weight"), "");
    expect([data.name, data.about, data.weight]).toEqual(["", undefined, undefined]);
  });
});

describe("a form inside another one's React tree", () => {
  it("does not submit the outer one", async () => {
    const outer = vi.fn();
    const inner = vi.fn();
    const outerForm = createAsFormDef(TwoFieldsForm);
    const innerForm = createAsFormDef(TwoFieldsForm);
    Object.assign(outerForm.formData.value as object, { first: "x" });
    Object.assign(innerForm.formData.value as object, { first: "y" });
    const { createPortal } = await import("react-dom");
    const { container } = await render(
      <AsForm
        def={outerForm.def}
        formData={outerForm.formData}
        types={types}
        onSubmit={outer}
        renderFooter={() =>
          createPortal(
            <AsForm
              def={innerForm.def}
              formData={innerForm.formData}
              types={types}
              onSubmit={inner}
              id="inner"
            />,
            document.body,
          )
        }
      />,
    );
    await submit(document.querySelector<HTMLFormElement>("#inner")!);
    expect([inner.mock.calls.length, outer.mock.calls.length]).toEqual([1, 0]);
    await submit(container.querySelector("form")!);
    expect([inner.mock.calls.length, outer.mock.calls.length]).toEqual([1, 1]);
  });

  it("does not submit a plain form of the app either", async () => {
    const outer = vi.fn();
    const { def, formData } = createAsFormDef(TwoFieldsForm);
    const { createPortal } = await import("react-dom");
    await render(
      <form onSubmit={outer}>
        {createPortal(
          <AsForm def={def} formData={formData} types={types} id="inner" />,
          document.body,
        )}
      </form>,
    );
    await submit(document.querySelector<HTMLFormElement>("#inner")!);
    expect(outer).not.toHaveBeenCalled();
  });
});

describe("useAsTextInput", () => {
  it("leaves the text to the parent once it is composed", async () => {
    function Upper() {
      const [value, setValue] = useState("");
      return (
        <input {...useAsTextInput(value, (text) => setValue(text.toUpperCase())).inputProps} />
      );
    }
    const { container } = await render(<Upper />);
    const element = container.querySelector("input")!;
    compose(element, "ab");
    await settle();
    expect(element.value).toBe("ab");
    endComposition(element);
    await settle();
    expect(element.value).toBe("AB");
  });
});
