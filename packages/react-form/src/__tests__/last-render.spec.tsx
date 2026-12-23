import { useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { expect, it, vi } from "vitest";
import {
  AsForm,
  AsFormRoot,
  useAsForm,
  useAsFormDef,
  useAsFormState,
  useTracked,
  useAsSibling,
  type AsFormHandle,
  type AsFormState,
} from "../index";
import { TeamForm } from "./fixtures/forms.as";
import { types } from "./form-helpers";
import { button, click, input, render, settle } from "./helpers";

// A result that says the same is kept. The data of a form is edited in place, so what a component
// reads of it has to be another object after each edit.

const TEAM = { members: [{ name: "Ada", shift: "day", phones: ["1"] }] };
const READS: Record<string, (state: AsFormState) => unknown> = {
  "the whole state": (state) => ({ ...state }).changes,
  changes: (state) => state.changes,
  "a new object of them": (state) => ({ changes: state.changes }),
  "what they hold": (state) => state.changes.map((change) => change.after),
  "the patch": (state) => state.getPatch(),
  "a part of the patch": (state) => ({ members: state.getPatch().members }),
  data: (state) => state.data,
  "a row of it": (state) => (state.data as typeof TEAM).members.at(-1),
  "the last rows": (state) => (state.data as typeof TEAM).members.slice(-1),
};

it.each(Object.keys(READS))("follows each edit of a new row: %s", async (name) => {
  function Page() {
    const { def, formData } = useAsFormDef(TeamForm, { data: TEAM as never, mode: "edit" });
    const form = useAsForm({ def, formData, trackChanges: true });
    const said = useAsFormState(READS[name]!, form as AsFormHandle);
    return (
      <>
        <output>{JSON.stringify(said)}</output>
        <AsForm form={form} types={types} />
      </>
    );
  }
  const { container } = await render(<Page />);
  await click(button(container, "Add member"));
  const said = () => container.querySelector("output")!.textContent;
  const names = () => [...container.querySelectorAll<HTMLInputElement>("input[name=name]")];
  for (const text of ["B", "Bo", "Bob"]) {
    input(names().at(-1)!, text);
    await settle();
    expect(said()).toContain(`"${text}"`);
  }
});

it("a value inside the form follows each edit in place, also in a new object", async () => {
  function Members() {
    const [members] = useAsSibling<typeof TEAM.members>("members");
    const inObject = useTracked(() => ({ first: members?.[0] }));
    return <output>{JSON.stringify([members, inObject])}</output>;
  }
  function Page() {
    const { def, formData } = useAsFormDef(TeamForm, { data: TEAM as never });
    return <AsForm def={def} formData={formData} types={types} renderAfter={() => <Members />} />;
  }
  const { container } = await render(<Page />);
  for (const text of ["B", "Bo"]) {
    input(container.querySelector<HTMLInputElement>("input[name=name]")!, text);
    await settle();
    expect(container.querySelector("output")!.textContent!.split(`"${text}"`)).toHaveLength(3);
  }
});

it("an object that was edited, and then copied, is another one: context, errors, data", async () => {
  const given = {
    formContext: { rights: { edit: false }, name: "Ada" },
    errors: {} as Record<string, string>,
    data: { members: [{ name: "Ada", shift: "day", phones: ["1"] }] },
  };
  let set!: (next: typeof given) => void;
  function Page() {
    const [{ data, ...options }, setState] = useState(given);
    useEffect(() => {
      set = (next) => flushSync(() => setState(next));
    }, []);
    const { def, formData } = useAsFormDef(TeamForm, { data: data as never });
    const form = useAsForm({ def, formData, ...options }) as AsFormHandle;
    const said = useAsFormState(
      (state) => JSON.stringify([state.formContext, state.errors, state.data]),
      form,
    );
    return <AsFormRoot form={form} children={<output>{said}</output>} />;
  }
  const { container } = await render(<Page />);
  const said = () => JSON.parse(container.querySelector("output")!.textContent!);
  given.formContext.name = "Bob";
  given.formContext.rights.edit = true;
  given.errors.members = "No";
  given.data.members = [];
  set({
    formContext: { ...given.formContext },
    errors: { ...given.errors },
    data: { ...given.data },
  });
  await settle();
  expect(said()).toEqual([
    { rights: { edit: true }, name: "Bob" },
    { members: "No" },
    { members: [] },
  ]);
});

it("a store in the context that is edited in place shows with the next render, and that ends", async () => {
  const store = { count: 0 };
  let renders = 0;
  let again!: (times: number) => void;
  function Page() {
    renders++;
    const [, setTimes] = useState(0);
    useEffect(() => {
      again = (times) => flushSync(() => setTimes(times));
    }, []);
    const { def, formData } = useAsFormDef(TeamForm);
    const form = useAsForm({ def, formData, formContext: { store } }) as AsFormHandle;
    const said = useAsFormState((state) => ({ context: state.formContext }), form);
    return <AsFormRoot form={form} children={<output>{JSON.stringify(said)}</output>} />;
  }
  const { container } = await render(<Page />);
  for (const times of [1, 2, 3]) {
    renders = 0;
    store.count = times;
    again(times);
    await settle();
    expect(container.querySelector("output")!.textContent).toContain(`"count":${times}`);
    expect(renders).toBeLessThan(4);
  }
});

it("a getter in the context is read by the app alone", async () => {
  const user = vi.fn(() => {
    throw new Error("Nobody is signed in.");
  });
  const formContext = Object.defineProperty({ rights: {} }, "user", {
    enumerable: true,
    get: user,
  });
  function Page() {
    const { def, formData } = useAsFormDef(TeamForm);
    const form = useAsForm({ def, formData, formContext }) as AsFormHandle;
    const isDirty = useAsFormState((state) => state.isDirty, form);
    return <AsFormRoot form={form} children={<output>{String(isDirty)}</output>} />;
  }
  const { container } = await render(<Page />);
  expect(container.textContent).toBe("false");
  expect(user).not.toHaveBeenCalled();
});
