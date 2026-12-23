import { afterEach, describe, expect, it } from "vitest";
import { keepRowFocus } from "./row-focus";

let stop: () => void = () => {};
afterEach(() => {
  stop();
  document.body.innerHTML = "";
});

function setup() {
  document.body.innerHTML = `
    <div id="box"><table>
      <thead><tr><th><button id="head"></button></th></tr></thead>
      <tbody tabindex="0"><tr id="row"><td><button id="delete"></button></td></tr></tbody>
    </table></div>
    <button id="outside"></button>`;
  const el = (id: string) => document.getElementById(id)!;
  stop = keepRowFocus(el("box"));
  return { el, body: el("box").querySelector("tbody")! };
}

const settled = () => new Promise((resolve) => setTimeout(resolve));

describe("keepRowFocus", () => {
  it("gives the focus to the rows when the row that had it is taken out", async () => {
    const { el, body } = setup();
    el("delete").focus();
    el("row").remove();
    await settled();
    expect(document.activeElement).toBe(body);
  });

  it("does so once the dialog closes that was opened from the row", async () => {
    const { el, body } = setup();
    el("delete").focus();
    const dialog = document.createElement("div");
    dialog.setAttribute("role", "alertdialog");
    dialog.innerHTML = "<button></button>";
    document.body.append(dialog);
    const confirm = dialog.querySelector("button")!;
    confirm.focus();
    el("row").remove();
    await settled();
    expect(document.activeElement).toBe(confirm);
    dialog.remove();
    await settled();
    expect(document.activeElement).toBe(body);
  });

  it("leaves the focus where the user has put it", async () => {
    const { el } = setup();
    el("delete").focus();
    el("outside").focus();
    el("row").remove();
    await settled();
    expect(document.activeElement).toBe(el("outside"));
  });

  it("takes no focus after a press beside every control", async () => {
    const { el } = setup();
    el("delete").focus();
    el("delete").blur();
    await settled();
    el("row").remove();
    await settled();
    expect(document.activeElement).toBe(document.body);
  });
});
