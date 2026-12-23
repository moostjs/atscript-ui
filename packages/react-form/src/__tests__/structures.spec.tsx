import { useState } from "react";
import { createFormDef } from "@atscript/ui";
import { describe, expect, it, vi } from "vitest";
import { AsField, AsFieldShell, AsForm, useAsArray, type TAsComponentProps } from "../index";
import {
  ArrayButtonsForm,
  ListsForm,
  NamesForm,
  ProfileForm,
  RowsOfRowsForm,
  TeamForm,
} from "./fixtures/forms.as";
import { renderForm, types } from "./form-helpers";
import {
  button,
  click,
  control,
  field,
  markupOf,
  press,
  render,
  section,
  settle,
  type,
} from "./helpers";

const team = () => ({
  members: [
    { name: "Ann", shift: "day", phones: ["1"] },
    { name: "Ben", shift: "night", phones: ["2", "22"] },
    { name: "Cat", shift: "day", phones: [] },
  ],
});

describe("the rows of an array", () => {
  it("are counted", async () => {
    const { container } = await renderForm(TeamForm, team());
    const counts = [...container.querySelectorAll(".as-array-items-chip")].map(
      (el) => el.textContent,
    );
    expect(counts).toEqual(["3 items", "1 item", "2 items", "0 items"]);
  });

  it("keep their elements, their focus and their open sections when one above them goes", async () => {
    const { container, data } = await renderForm(TeamForm, team());
    const rows = () =>
      [
        ...section(container, "Members").querySelectorAll("details[data-object-level='2']"),
      ] as HTMLDetailsElement[];
    const [ann, ben, cat] = rows();
    ben!.open = false;
    ben!.dispatchEvent(new Event("toggle"));
    await settle();
    const catName = control(cat!, "Name");
    catName.focus();
    await click(button(ann!, "Remove"));
    expect(rows()).toEqual([ben, cat]);
    expect([ben!.open, cat!.open]).toEqual([false, true]);
    expect(document.activeElement).toBe(catName);
    await type(catName, "Cleo");
    expect(data.members.map((row: { name: string }) => row.name)).toEqual(["Ben", "Cleo"]);
    expect(control(ben!, "Name").value).toBe("Ben");
  });

  it("read and write their own place at any moment, also before React renders again", async () => {
    const fields = new Map<string, { value?: string; onChange: (value: string) => void }>();
    const removers: (() => void)[] = [];
    function Word({ value, onChange }: TAsComponentProps<string>) {
      fields.set(value!, { value, onChange });
      return value;
    }
    function Words({ field: array }: TAsComponentProps) {
      return useAsArray(array).rows.map((row) => {
        removers[row.index] = row.remove;
        return <AsField key={row.key} field={row.field} />;
      });
    }
    const { data } = await renderForm(ListsForm, { words: ["a", "b", "c"] }, {
      types: { ...types, text: Word, array: Words },
    } as object);
    removers[0]!();
    fields.get("b")!.onChange("B");
    // The row that went has no place any more.
    fields.get("a")!.onChange("A");
    expect(data.words).toEqual(["B", "c"]);
  });

  it("follow rows the app adds and removes itself", async () => {
    const { container, data } = await renderForm(ListsForm, { words: ["a", "b"] });
    const words = section(container, "Words");
    const values = () => [...words.querySelectorAll("input")].map((input) => input.value);
    data.words.push("c");
    await settle();
    expect(values()).toEqual(["a", "b", "c"]);
    data.words = ["z"];
    await settle();
    expect(values()).toEqual(["z"]);
  });

  it("have radio buttons of their own", async () => {
    const { container } = await renderForm(TeamForm, team());
    const shifts = [...container.querySelectorAll<HTMLInputElement>("[type=radio]")];
    expect(new Set(shifts.map((radio) => radio.name)).size).toBe(3);
  });

  it("render again only for what changed in them", async () => {
    const renders = vi.fn();
    function Word({ value, name, arrayIndex }: TAsComponentProps<string>) {
      renders(arrayIndex);
      return <p>{`${name} ${value}`}</p>;
    }
    const { container, data } = await renderForm(ListsForm, { words: ["a", "b"] }, {
      types: { ...types, text: Word },
    } as object);
    renders.mockClear();
    data.words[1] = "B";
    await settle();
    expect(renders.mock.calls).toEqual([[1]]);
    renders.mockClear();
    await click(button(container, "Add word"));
    expect(renders.mock.calls).toEqual([[2]]);
  });
});

describe("the buttons of an array", () => {
  it("add a row, with the focus in it", async () => {
    const { container, data } = await renderForm(ListsForm, { words: ["a"] });
    const words = section(container, "Words");
    await click(button(words, "Add word"));
    expect(data.words).toEqual(["a", ""]);
    expect(document.activeElement).toBe(words.querySelectorAll("input")[1]);
    await click(button(words, "Add word"));
    expect(button(words, "Add word").disabled).toBe(true);
  });

  // WHY: nothing read the two annotations, though they were declared and documented.
  it("are named by @ui.array.add.label and @ui.array.remove.label", async () => {
    const { container } = await renderForm(ArrayButtonsForm, {
      words: ["a", "b"],
      people: [{ name: "Ann" }],
      codes: [1],
      notes: ["x"],
    });
    const adds = [...container.querySelectorAll(".as-array-add-btn")];
    expect(adds.map((add) => add.textContent)).toEqual([
      "New word",
      "Add item",
      "New code",
      "Add note",
    ]);
    const removes = [...container.querySelectorAll<HTMLElement>(".as-field-remove-btn")];
    const names = ["Remove word", "Remove word", "Remove person", "Remove code", "Remove"];
    expect(removes.map((remove) => remove.getAttribute("aria-label"))).toEqual(names);
    expect(removes.map((remove) => remove.title)).toEqual(names);
  });

  // WHY: a row that is an array or a tuple could not be removed.
  it("are there for rows that are arrays or tuples too", async () => {
    const { container, data } = await renderForm(RowsOfRowsForm, {
      points: [
        [1, 2],
        [3, 4],
      ],
      mixed: ["x", ["y"]],
      fixed: [[5, 6]],
    });
    const removes = (title: string) => [
      ...section(container, title).querySelectorAll<HTMLButtonElement>(
        ":scope > .as-collapsible-body > details > summary .as-field-remove-btn",
      ),
    ];
    const names = (title: string) =>
      removes(title).map((button) => button.getAttribute("aria-label"));
    const pressed = async (remove: HTMLButtonElement | undefined) => {
      remove!.focus();
      await click(remove);
    };
    expect(names("Points")).toEqual(["Remove point", "Remove point"]);
    expect(names("Mixed")).toEqual(["Remove"]);
    expect(names("Fixed")).toEqual([]);

    await pressed(removes("Points")[0]);
    expect(data.points).toEqual([[3, 4]]);
    // `@expect.minLength 1`: the last one stays, and its section is as open as before.
    const [last] = removes("Points");
    expect(last!.disabled).toBe(true);
    expect(last!.closest("details")!.open).toBe(true);
    expect(document.activeElement!.textContent).toBe("Add item");
    await pressed(removes("Mixed")[0]);
    expect(data.mixed).toEqual(["x"]);
  });

  it("hold back an Enter that is kept down, until it is released", async () => {
    const onSubmit = vi.fn();
    const { container } = await renderForm(ListsForm, { words: [] }, { onSubmit });
    const add = button(container, "Add word");
    add.focus();
    press(add, "Enter");
    await click(add);
    const input = document.activeElement!;
    expect(input.tagName).toBe("INPUT");
    // The key goes on in the new input, where it would submit the form.
    expect(press(input, "Enter", { repeat: true }).defaultPrevented).toBe(true);
    input.dispatchEvent(new KeyboardEvent("keyup", { key: "Enter", bubbles: true }));
    expect(press(input, "Enter").defaultPrevented).toBe(false);
  });

  it("move the focus to the remove button of the next row, else to the add button", async () => {
    const { container } = await renderForm(ListsForm, { words: ["a", "b"] });
    const words = section(container, "Words");
    const removers = () => [...words.querySelectorAll<HTMLElement>("[aria-label=Remove]")];
    removers()[0]!.focus();
    await click(removers()[0]);
    expect(document.activeElement).toBe(removers()[0]);
    await click(removers()[0]);
    expect(document.activeElement).toBe(button(words, "Add word"));
  });

  it("set and unset an optional one", async () => {
    const { container, data } = await renderForm(ListsForm);
    await click(button(container, "Add Notes"));
    await settle();
    expect(data.notes).toEqual([""]);
    const notes = section(container, "Notes");
    expect(document.activeElement).toBe(notes.querySelector("input"));
    await click(button(notes, "Unset Notes"));
    expect(data.notes).toBeUndefined();
  });

  it("offer the variants of a union", async () => {
    const { container, data } = await renderForm(ListsForm);
    const entries = section(container, "Entries");
    await click(button(entries, "Add entry"));
    const variants = [...entries.querySelectorAll(".as-dropdown-item")];
    expect(variants).toHaveLength(2);
    await click(variants[1]);
    expect(entries.querySelector(".as-dropdown-menu")).toBeNull();
    expect(entries.querySelector("input")!.type).toBe("number");
    expect(data.entries).toHaveLength(1);
  });
});

describe("a tuple", () => {
  it("is filled when it is added, one field per position", async () => {
    const { container, data } = await renderForm(ListsForm);
    await click(button(container, "Add Place"));
    await settle();
    const place = section(container, "Place");
    expect(place.querySelectorAll("input")).toHaveLength(2);
    await type(place.querySelectorAll("input")[1]!, "7");
    expect(data.place[1]).toBe(7);
    await click(button(place, "Unset Place"));
    expect(data.place).toBeUndefined();
  });
});

describe("a union", () => {
  it("offers its variants, and keeps what was typed in one when it is switched", async () => {
    const { container, data } = await renderForm(ListsForm);
    await click(button(container, "Add Reference"));
    await click(container.querySelector(".as-object-empty .as-dropdown-item"));
    await settle();
    const text = control(container, "Reference");
    expect(document.activeElement).toBe(text);
    await type(text, "abc");
    expect(data.reference).toBe("abc");
    const shell = field(container, "Reference");
    await click(shell.querySelector(".as-variant-trigger"));
    await click(shell.querySelectorAll(".as-dropdown-item")[1]);
    expect(control(container, "Reference").type).toBe("number");
    await type(control(container, "Reference"), "5");
    expect(data.reference).toBe(5);
    await click(field(container, "Reference").querySelector(".as-variant-trigger"));
    await click(field(container, "Reference").querySelectorAll(".as-dropdown-item")[0]);
    expect(control(container, "Reference").value).toBe("abc");
  });

  it("stays while its input is emptied, and is not set once the focus leaves", async () => {
    const { container, data } = await renderForm(ListsForm, { reference: "abc" });
    const text = control(container, "Reference");
    await type(text, "");
    expect(data.reference).toBeUndefined();
    expect(control(container, "Reference")).toBe(text);
    text.blur();
    await settle();
    expect(button(container, "Add Reference")).toBeDefined();
  });
});

describe("a row of several elements", () => {
  it("counts as one when the focus goes to the next remove button", async () => {
    function Word(props: TAsComponentProps<string>) {
      return (
        <>
          <AsFieldShell {...props} />
          <hr />
        </>
      );
    }
    const { container } = await renderForm(ListsForm, { words: ["a", "b", "c"] }, {
      types: { ...types, text: Word },
    } as object);
    const removes = () => [
      ...section(container, "Words").querySelectorAll<HTMLElement>("[aria-label=Remove]"),
    ];
    const last = removes()[2];
    removes()[1]!.focus();
    await click(removes()[1]);
    expect(removes()).toHaveLength(2);
    expect(document.activeElement).toBe(last);
  });
});

it("an array as the form itself (level 0) is a card with its title and buttons, and starts open", async () => {
  const formData = { value: ["a"] };
  const { container } = await render(
    <AsForm def={createFormDef(NamesForm)} formData={formData} types={types} />,
  );
  const card = section(container, "Names");
  expect(card.dataset.objectLevel).toBe("0");
  expect(card.className).toContain("as-collapsible-island");
  expect(card.open).toBe(true);
  await click(button(card, "Add item"));
  expect(formData.value).toEqual(["a", ""]);
});

describe("useAsArray", () => {
  it("is enough for an array of one's own", async () => {
    function Words({ field: array }: TAsComponentProps) {
      const { rows, addItem, canAdd, addLabel, removeLabel } = useAsArray(array);
      const [filter, setFilter] = useState("");
      return (
        <ul data-filter={filter} onClick={() => setFilter("x")}>
          {rows.map((row) => (
            <li key={row.key}>
              <AsField field={row.field} />
              <button onClick={row.remove}>
                {removeLabel} {row.index}
              </button>
            </li>
          ))}
          <button disabled={!canAdd} onClick={() => addItem()}>
            {addLabel}
          </button>
        </ul>
      );
    }
    const { container, data } = await renderForm(ArrayButtonsForm, { words: ["a", "b"] }, {
      types: { ...types, array: Words },
    } as object);
    await click(button(container, "Remove word 0"));
    await click(button(container, "New word"));
    expect(data.words).toEqual(["b", ""]);
  });
});

// WHY: the button that unsets goes with the value, and the focus fell to `<body>`.
describe("the focus after a field is unset or cleared", () => {
  const ADD = "as-object-empty-add";

  async function press(
    type: Parameters<typeof renderForm>[0],
    value: Record<string, unknown>,
    label: string,
    root = (container: HTMLElement): ParentNode => container,
  ) {
    const { container } = await renderForm(type, value);
    const unset = button(root(container), label);
    unset.focus();
    await click(unset);
    return document.activeElement!;
  }

  it("goes to the button that adds it again", async () => {
    expect((await press(ListsForm, { notes: ["a"] }, "Unset Notes")).className).toBe(ADD);
    expect((await press(ListsForm, { place: [1, 2] }, "Unset Place")).className).toBe(ADD);
    const reference = (container: HTMLElement) => field(container, "Reference");
    expect((await press(ListsForm, { reference: "x" }, "Unset value", reference)).className).toBe(
      ADD,
    );
    const billing = { billing: { company: "ACME" } };
    expect((await press(ProfileForm, billing, "Unset Billing")).className).toBe(ADD);
  });

  it("goes to the Not set of an input, to the add button of a cleared array", async () => {
    const nickname = (container: HTMLElement) => field(container, "Nickname");
    const focused = await press(ProfileForm, { nickname: "x" }, "Unset value", nickname);
    expect(focused.className).toBe("as-no-data");
    expect((await press(ListsForm, { words: ["a"] }, "Clear Words")).className).toBe(
      "as-array-add-btn",
    );
  });
});

// WHY: scripts and recordings of the page read attributes, and what a user types may be a secret.
it("no text a user typed is in an attribute beyond the value of its input", async () => {
  const { container } = await renderForm(ProfileForm, { address: { city: "" } });
  const boxes = [...container.querySelectorAll<HTMLInputElement>("input[type=text], textarea")];
  expect(boxes.length).toBeGreaterThanOrEqual(3);
  for (const box of boxes) if (!box.readOnly) await type(box, "987654");
  expect(boxes[0]!.value).toBe("987654");
  expect(markupOf(container)).not.toContain("987654");
});
