import { expect, it } from "vitest";
import {
  AsForm,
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
