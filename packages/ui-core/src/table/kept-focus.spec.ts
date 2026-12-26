import { afterEach, expect, it } from "vitest";
import { giveFocusBack } from "./kept-focus";

afterEach(() => {
  document.body.innerHTML = "";
});

function setup(html: string) {
  document.body.innerHTML = `<input><section>${html}</section>`;
  return document.querySelector("section")!;
}
const option = '<b role="option" tabindex="-1">a</b><b role="option" tabindex="0">b</b>';
const alert = '<p role="alert"><button>Try again</button></p>';

it("goes to the button, else to the Tab stop of the list", () => {
  giveFocusBack(setup(alert));
  expect(document.activeElement!.textContent).toBe("Try again");
  giveFocusBack(setup(option));
  expect(document.activeElement!.textContent).toBe("b");
});

it("without either to the element itself, for as long as it has it", () => {
  const root = setup("<p>No matching values</p>");
  giveFocusBack(root);
  expect(document.activeElement).toBe(root);
  expect(root.getAttribute("tabindex")).toBe("-1");
  root.blur();
  expect(root.hasAttribute("tabindex")).toBe(false);
});

it("keeps a `tabindex` of the app, and leaves the focus where the user has put it", () => {
  const root = setup("");
  root.tabIndex = 0;
  giveFocusBack(root);
  root.blur();
  expect(root.getAttribute("tabindex")).toBe("0");
  const input = document.querySelector("input")!;
  input.focus();
  giveFocusBack(root);
  expect(document.activeElement).toBe(input);
});
