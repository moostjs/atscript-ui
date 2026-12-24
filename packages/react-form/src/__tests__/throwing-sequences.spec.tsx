import { useEffect } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { AsForm, useAsForm, useAsFormDef, useAsFormState, type AsFormHandle } from "../index";
import { AnyForm } from "./fixtures/throwing-forms.as";
import { types } from "./form-helpers";
import { control, input, markupOf, render, settle } from "./helpers";

// Functions of the app throw and answer again, in any order, while the user types and records come.
// WHY: a part that is held back too long shows only after some order of these. What must hold after
// each: but for the texts of those that throw now, the page is that of a form that never saw one
// throw; and all of it once they answer.

beforeEach(() => {
  vi.stubGlobal("reportError", () => {});
  // The core tells what a computed value throws, and that a record replaced edits.
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** What each function makes on the page. */
const MADE: Record<string, RegExp> = {
  title: /Record \w+/g,
  submit: /Send \w+/g,
  hint: /Hint \w+/g,
  placeholder: /For \w+/g,
  classes: /is-\d/g,
  label: /Pick of \w+/g,
  options: /q\d/g,
  line: /Line of \w+/g,
};
/** What these say is no text: nothing is compared while they throw. */
const STATES = ["disabled", "hidden", "value"];
type Fails = Record<string, boolean>;

let form!: AsFormHandle<any>;
function State() {
  const { title, data } = useAsFormState((state) => ({ title: state.title, data: state.data }));
  return <output>{JSON.stringify([title, data])}</output>;
}
function Page({ data, fails }: { data: any; fails: Fails }) {
  const { def, formData } = useAsFormDef(AnyForm, { data });
  const handle = useAsForm<any>({
    def,
    formData,
    formContext: { fails },
    defaultOpenSections: true,
    firstValidation: "on-submit",
  });
  useEffect(() => {
    form = handle;
  }, [handle]);
  return <AsForm form={handle} types={types} renderAfter={() => <State />} />;
}

/** All there is to see but `without`, tag by tag. The ids and the order of attributes differ. */
const seen = (root: Element, without: RegExp[]) => [
  ...without
    .reduce((markup, made) => markup.replaceAll(made, "…"), markupOf(root))
    .replaceAll(/_r_\w+_/g, "id")
    .split(/(?=<)/)
    .map((tag) =>
      tag.replace(/( [\w-]+="[^"]*")+/, (all) => all.match(ATTRIBUTE)!.sort().join("")),
    ),
  ...[...root.querySelectorAll<HTMLInputElement>("input, select")].map(({ value }) => value),
];

const ATTRIBUTE = / [\w-]+="[^"]*"/g;

/** Numbers in `[0, 1)`, the same ones for a seed (mulberry32). */
function random(seed: number) {
  let state = seed * 2654435761;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

const SEEDS = Array.from({ length: 12 }, (_, i) => i + 16);
const STEPS = 12;

it.each(SEEDS)("shows what a new form shows, once all functions answer (%i)", async (seed) => {
  const next = random(seed);
  const oneOf = <T,>(list: T[]) => list[Math.floor(next() * list.length)]!;
  const record = () => {
    const qty = Math.floor(next() * 9);
    const n = Math.floor(next() * 100);
    return { name: `n${n}`, qty, code: `c${n}`, pick: "a", extra: "x", lines: [{ product: "p" }] };
  };
  let data: any = record();
  let fails: Fails = { letters: true };
  let isTaken = false;
  const { container, rerender } = await render(<Page data={data} fails={fails} />);
  const write = (label: string, ...texts: string[]) => {
    const element = control(container, label);
    element.focus();
    for (const text of texts) {
      input(element, text);
      expect(element.value).toBe(text);
    }
  };
  const steps = {
    name: () => write("Name", oneOf(["na", "nt", "nb", "ntt"])),
    qty: () => write("Quantity", String(Math.floor(next() * 9))),
    // Letter by letter, faster than anything can settle.
    code: () =>
      write("Code", ...oneOf([["h", "he"], ["h", "hh", "hhh"], ["x"], ["e", "eh", "ehx"]])),
    fail: () => {
      const some = [...Object.keys(MADE), ...STATES].filter(() => next() < 0.2);
      fails = Object.fromEntries(["letters", ...some].map((name) => [name, true]));
      return rerender(<Page data={data} fails={fails} />);
    },
    answer: () => rerender(<Page data={data} fails={(fails = {})} />),
    record: () => {
      form.clearErrors();
      isTaken = false;
      return rerender(<Page data={(data = record())} fails={fails} />);
    },
    error: () => {
      form.setErrors({ pick: "Taken" });
      isTaken = true;
    },
  };
  const done: string[] = [];
  for (let step = 0; step < STEPS; step++) {
    const name = oneOf(["name", "qty", "code", "fail", "answer", "record", "error"] as const);
    done.push(name);
    await steps[name]();
    await settle();
    if (!STATES.some((state) => fails[state])) await compare();
  }
  await steps.answer();
  write("Name", "nb");
  write("Code", "e");
  await settle();
  await compare(true);

  async function compare(submits = false) {
    const own = form;
    const other = await render(<Page data={own.getState().data} fails={{}} />);
    const fresh = form;
    form = own;
    if (isTaken) {
      fresh.setErrors({ pick: "Taken" });
      await settle();
      expect(container.textContent).toContain("Taken");
    }
    if (submits) {
      expect([own, fresh].map((one) => one.submit().ok)).toEqual([false, false]);
      await settle();
      expect(container.textContent).toContain("No e for nb");
    }
    const { name, code } = own.getState().data;
    const throwing = {
      ...fails,
      title: fails.title || (fails.letters && name.includes("t")),
      hint: fails.hint || (fails.letters && code.includes("h")),
    } as Fails;
    const without = Object.keys(MADE).flatMap((made) => (throwing[made] ? [MADE[made]!] : []));
    expect(seen(container, without), done.join()).toEqual(seen(other.container, without));
    other.unmount();
    other.container.remove();
  }
});
