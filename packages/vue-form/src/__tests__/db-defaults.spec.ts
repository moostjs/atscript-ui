import { afterEach, describe, expect, it } from "vitest";
import { nextTick } from "vue";
import type { AsFormExposed } from "../components/types";
import { DbdCreateCounter, DbdCreateTicket } from "./fixtures/db-defaults-forms.as";
import { fieldOf, mountForm } from "./helpers";

// Since 0.1.206 a create form treats a field the database fills when an insert
// leaves it out (`@db.default*`) as optional: it starts unset, empties to unset,
// is validated only when filled, and a create payload leaves it out.

const UUID = "3f2b8c1e-4a5d-4e6f-9a7b-1c2d3e4f5a6b";

afterEach(() => {
  document.body.innerHTML = "";
});

const submit = (wrapper: { vm: unknown }) => (wrapper.vm as AsFormExposed).submit();

describe("create form: fields the database fills", () => {
  // WHY: the reported bug — a hidden uuid key started at "" and the form refused to submit, unseen.
  it("a hidden uuid key left empty: the submit succeeds and the payload has no key", async () => {
    const { wrapper, formData } = mountForm(DbdCreateTicket);
    expect("ID" in formData.value).toBe(false);
    await fieldOf(wrapper, "Title").find("input").setValue("Fix");
    const result = submit(wrapper);
    expect(result).toEqual({ ok: true, data: { title: "Fix" } });
    expect(wrapper.emitted("submit")).toEqual([[{ title: "Fix" }]]);
  });

  it("a value the user fills in is validated and sent", async () => {
    const { wrapper, formData } = mountForm(DbdCreateTicket);
    await fieldOf(wrapper, "Title").find("input").setValue("Fix");
    formData.value.ID = "not-a-uuid";
    await nextTick();
    const failed = submit(wrapper);
    expect(failed.ok).toBe(false);
    expect(!failed.ok && failed.errors.map((e) => e.path)).toEqual(["ID"]);

    formData.value.ID = UUID;
    await fieldOf(wrapper, "Code").find("input").setValue("y");
    expect(submit(wrapper)).toEqual({ ok: true, data: { ID: UUID, title: "Fix", code: "y" } });
  });

  it("a shown field emptied again is unset and left out", async () => {
    const { wrapper, formData } = mountForm(DbdCreateTicket);
    await fieldOf(wrapper, "Title").find("input").setValue("Fix");
    const code = fieldOf(wrapper, "Code").find("input");
    await code.setValue("y");
    await code.setValue("");
    expect(formData.value.code).toBeUndefined();
    const result = submit(wrapper);
    expect(result.ok).toBe(true);
    expect(JSON.parse(JSON.stringify(result.ok && result.data))).toEqual({ title: "Fix" });
  });

  it("an auto-increment number key starts empty and is left out", async () => {
    const { wrapper, formData } = mountForm(DbdCreateCounter);
    expect(formData.value).toEqual({ name: "" });
    expect(fieldOf(wrapper, "Id").find<HTMLInputElement>("input").element.value).toBe("");
    await fieldOf(wrapper, "Name").find("input").setValue("A");
    expect(submit(wrapper)).toEqual({ ok: true, data: { name: "A" } });
  });
});

describe("edit form: unchanged", () => {
  // WHY: on an edit form the key is the stored row's: present, validated and sent.
  it("the loaded key is kept and sent", () => {
    const { wrapper } = mountForm(DbdCreateTicket, {
      defOptions: { mode: "edit" },
      initialValue: { ID: UUID, title: "Fix", code: "x" },
    });
    expect(submit(wrapper)).toEqual({ ok: true, data: { ID: UUID, title: "Fix", code: "x" } });
  });
});
