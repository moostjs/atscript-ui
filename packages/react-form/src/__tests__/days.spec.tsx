import type { UiTranslate } from "@atscript/ui";
import { describe, expect, it, vi } from "vitest";
import { AsForm, AsLocaleProvider, createAsFormDef } from "../index";
import { DaysForm } from "./fixtures/days.as";
import { submit, types } from "./form-helpers";
import { control, field, input, render, settle } from "./helpers";

async function newForm(value: Record<string, unknown> = {}, translate?: UiTranslate) {
  const { def, formData } = createAsFormDef(DaysForm);
  Object.assign(formData.value, value);
  const onSubmit = vi.fn();
  const { container } = await render(
    <AsLocaleProvider locale={translate ? "de" : "en"} translate={translate}>
      <AsForm
        def={def}
        formData={formData as { value: unknown }}
        types={types}
        onSubmit={onSubmit}
      />
    </AsLocaleProvider>,
  );
  return {
    container,
    onSubmit,
    submit: async () => {
      await submit(container.querySelector("form")!);
      await settle();
      return [...container.querySelectorAll("[role=alert]")].map((one) => one.textContent);
    },
  };
}

describe.each(["Pacific/Auckland", "America/Los_Angeles", "UTC"])("a string.day, TZ=%s", (zone) => {
  it.each(["2026-09-27", "2026-03-08", "2026-12-31"])(
    "%s: picked, sent, shown again",
    async (day) => {
      vi.stubEnv("TZ", zone);
      const form = await newForm();
      const due = control(form.container, "Due");
      expect(due.type).toBe("date");
      input(due, day);
      await settle();
      expect(await form.submit()).toEqual([]);
      expect(form.onSubmit.mock.calls[0]![0]).toEqual({ due: day });
      const again = await newForm({ due: day });
      expect(control(again.container, "Due").value).toBe(day);
      vi.unstubAllEnvs();
    },
  );
});

it.each(["2026-02-30", "26-12-31", "12/31/2026", "2027-02-29"])(
  "a typed %s is refused, in the language of the app",
  async (typed) => {
    const value = { due: "2026-12-31", typed };
    const form = await newForm(value);
    expect(await form.submit()).toEqual(["Expected a real day such as 2026-12-31."]);
    expect(form.onSubmit).not.toHaveBeenCalled();
    const de: UiTranslate = (id) => (id === "DAY" ? "Kein Tag, wie 2026-12-31" : undefined);
    expect(await (await newForm(value, de)).submit()).toEqual(["Kein Tag, wie 2026-12-31"]);
  },
);

it("a day or a word: the day has its own name and input", async () => {
  const form = await newForm({ due: "2026-12-31", delivery: "2026-09-27" });
  const delivery = field(form.container, "Delivery");
  expect(delivery.querySelector<HTMLInputElement>("input[type=date]")!.value).toBe("2026-09-27");
  expect(delivery.querySelector(".as-variant-trigger")!.textContent).toBe("Date");
  expect(delivery.querySelector(".as-variant-trigger > .i-as-chevron-down")).not.toBeNull();
  expect(await form.submit()).toEqual([]);
  expect(form.onSubmit.mock.calls[0]![0]).toEqual({ due: "2026-12-31", delivery: "2026-09-27" });
});
