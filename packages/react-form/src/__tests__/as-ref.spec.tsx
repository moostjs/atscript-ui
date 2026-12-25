import { StrictMode, useState } from "react";
import {
  resetMetaCache,
  setValueHelpCacheTtl,
  type ClientFactory,
  type FormDef,
} from "@atscript/ui";
import { reactive } from "@atscript/ui-core/reactivity";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AsForm, AsRef, createAsFormDef, type AsRefProps } from "../index";
import { focusFirstField } from "@atscript/ui-core/form";
import { HiddenFirstForm, PickersFirstForm, PickersForm } from "./fixtures/forms.as";
import { types } from "./form-helpers";
import { button, click, control, field, press, render, settle, type, unmountAll } from "./helpers";

const text = { kind: "", designType: "string", tags: [] };
const META = {
  searchable: false,
  primaryKeys: ["code"],
  fields: { code: {}, name: {} },
  type: {
    $v: 2,
    metadata: {},
    type: {
      kind: "object",
      tags: [],
      propsPatterns: [],
      props: {
        code: { metadata: { "meta.id": true }, type: text },
        name: { metadata: { "ui.dict.label": true }, type: text },
      },
    },
  },
};
const CITIES = [
  { code: "BER", name: "Berlin" },
  { code: "BON", name: "Bonn" },
  { code: "LYO", name: "Lyon" },
];

beforeEach(() => setValueHelpCacheTtl(-1));
afterEach(() => {
  // Before the cache goes: a mounted picker would read its dictionary again.
  unmountAll();
  resetMetaCache();
  setValueHelpCacheTtl(5000);
});

/** A client that answers at once, and counts what it is asked. */
function dictionary({ broken = false } = {}) {
  const meta = vi.fn(async () => {
    if (broken) throw new Error("no such table");
    return META;
  });
  const query = vi.fn(async (request: unknown) => {
    const asked = JSON.stringify(request);
    return CITIES.filter(
      (city) => !/zz/i.test(asked) && (!/bon/i.test(asked) || city.code === "BON"),
    );
  });
  const clientFactory = (() => ({ meta, query })) as unknown as ClientFactory;
  return { meta, query, clientFactory };
}

function cityForm(value: Record<string, unknown> = {}): { def: FormDef; formData: { value: any } } {
  const { def, formData } = createAsFormDef(PickersForm);
  const city = def.fields.find((f) => f.path === "country")!;
  city.valueHelpInfo = {
    url: "/cities",
    targetField: "code",
    fill: [{ local: "title", target: "name" }],
  };
  Object.assign(formData.value as object, value);
  return { def, formData };
}

async function renderCity(value?: Record<string, unknown>, options?: { broken?: boolean }) {
  const { meta, query, clientFactory } = dictionary(options);
  const { def, formData } = cityForm(value);
  const rendered = await render(
    <AsForm def={def} formData={formData} types={types} clientFactory={clientFactory} />,
  );
  await settle();
  const shell = field(rendered.container, "Country");
  return {
    ...rendered,
    meta,
    query,
    shell,
    input: control(rendered.container, "Country"),
    data: (reactive(formData) as { value: any }).value,
    rows: () => [...shell.querySelectorAll(".as-ref-item")].map((row) => row.textContent),
  };
}

const search = () => new Promise((resolve) => setTimeout(resolve, 350));

describe("AsRef", () => {
  it("lists the dictionary on focus, and a pick writes the value and what the binding fills", async () => {
    const { input, rows, data, container, shell } = await renderCity();
    input.focus();
    await settle();
    expect(rows()).toEqual(["BERBerlin", "BONBonn", "LYOLyon"]);
    press(input, "ArrowDown");
    await settle();
    press(input, "ArrowDown");
    await settle();
    press(input, "Enter");
    await settle();
    expect([data.country, data.title]).toEqual(["BON", "Bonn"]);
    expect(control(container, "Title").value).toBe("Bonn");
    expect(shell.querySelector("[role=listbox]")).toBeNull();
    expect(input.value).toBe("BON");
    input.blur();
    await settle();
    expect(input.value).toBe("Bonn (BON)");
  });

  it("opens again on a click of the input that kept the focus", async () => {
    const { input, rows } = await renderCity();
    input.focus();
    await settle();
    press(input, "Escape");
    await settle();
    expect(rows()).toEqual([]);
    expect(document.activeElement).toBe(input);
    await click(input);
    await settle();
    expect(rows()).toHaveLength(3);
  });

  it("searches once the typing has paused, and puts the value's text back when it closes", async () => {
    const { input, rows, query, data } = await renderCity({ country: "BER" });
    expect(input.value).toBe("Berlin (BER)");
    query.mockClear();
    await type(input, "b");
    await type(input, "bon");
    expect(input.value).toBe("bon");
    await search();
    await settle();
    expect(query).toHaveBeenCalledTimes(1);
    expect(rows()).toEqual(["BONBonn"]);
    press(input, "Escape");
    await settle();
    expect([input.value, data.country]).toEqual(["BER", "BER"]);
  });

  // WHY: Enter picked the first row of the rows before: "bon" wrote "BER".
  it("picks no row of an earlier search with Enter: it searches at once, then picks from what came", async () => {
    const { shell, input, rows, query, data } = await renderCity();
    input.focus();
    await settle();
    const enter = async () => {
      const { defaultPrevented } = press(input, "Enter");
      await settle();
      return defaultPrevented;
    };
    let answer!: (how: "ok" | "fail") => void;
    const slowly = () => {
      const now = query.getMockImplementation()!;
      query.mockImplementationOnce(async (request) => {
        await new Promise<void>((resolve, reject) => {
          answer = (how) => (how === "ok" ? resolve() : reject(new Error("offline")));
        });
        return now(request);
      });
    };
    slowly();
    await type(input, "bon");
    query.mockClear();
    expect(await enter()).toBe(true);
    expect(query).toHaveBeenCalledTimes(1);
    // While the request runs, Enter is not the form's either.
    expect(await enter()).toBe(true);
    expect(query).toHaveBeenCalledTimes(1);
    answer("fail");
    await settle();
    expect(data.country ?? "").toBe("");
    // It is not "No results": nobody knows.
    const status = () => shell.querySelector(".as-ref-status")?.textContent;
    expect(status()).toBe("The search failed. Press Enter to try again.");
    // Another Enter searches again after a search that failed.
    expect(await enter()).toBe(true);
    expect(status()).toBeUndefined();
    expect(rows()).toEqual(["BONBonn"]);
    expect(await enter()).toBe(true);
    expect(data.country).toBe("BON");
    expect(await enter()).toBe(false);
  });

  // WHY: Enter right after Tab wrote the first row over a stored value the list does not have.
  it.each([
    ["BON", "BON"],
    ["ZOE", undefined],
    [undefined, undefined],
  ])("with %s stored, opens with %s marked, and Enter changes nothing", async (stored, row) => {
    const { input, data, shell, rows } = await renderCity({ country: stored, title: "my own" });
    const marked = () => shell.querySelector("[data-highlighted] .as-ref-item-id")?.textContent;
    input.focus();
    await settle();
    expect(marked()).toBe(row);
    expect(press(input, "Enter").defaultPrevented).toBe(true);
    await settle();
    expect([data.country, data.title]).toEqual([stored, "my own"]);
    expect(rows()).toHaveLength(row ? 0 : 3);
    if (row) press(input, "ArrowDown");
    await settle();
    press(input, "ArrowUp");
    await settle();
    expect(marked()).toBe(row ? "BER" : "LYO");
  });

  it("clears the value, what the pick filled, and the text", async () => {
    const { input, data, shell } = await renderCity();
    input.focus();
    await settle();
    press(input, "ArrowDown");
    await settle();
    press(input, "Enter");
    await settle();
    expect([data.country, data.title]).toEqual(["BER", "Berlin"]);
    await click(button(shell, "Clear Country"));
    expect([data.country, data.title, input.value]).toEqual([undefined, undefined, ""]);
    expect(document.activeElement).toBe(input);
    expect(shell.querySelector(".as-ref-clear")).toBeNull();
  });

  it.each(["×", "the app"])("cleared by %s in the open list, marks no row", async (by) => {
    const { input, data, shell, rows } = await renderCity({ country: "BER", title: "my own" });
    input.focus();
    await settle();
    if (by === "×") await click(button(shell, "Clear Country"));
    else data.country = undefined;
    await settle();
    expect(rows()).toHaveLength(3);
    expect(shell.querySelector("[data-highlighted]")).toBeNull();
    expect(press(input, "Enter").defaultPrevented).toBe(true);
    await settle();
    expect([data.country, data.title]).toEqual([undefined, "my own"]);
  });

  // WHY: Enter after "×" wrote the row that was marked before it.
  it.each(["a move", "a search"])("cleared after %s, marks no row either", async (how) => {
    const { input, data, shell, rows } = await renderCity({ country: "BON", title: "my own" });
    input.focus();
    await settle();
    if (how === "a move") press(input, "ArrowUp");
    else {
      await type(input, "bon");
      await search();
    }
    await settle();
    expect(shell.querySelector("[data-highlighted]")).not.toBeNull();
    await click(button(shell, "Clear Country"));
    await settle();
    expect(rows()).toHaveLength(3);
    press(input, "Enter");
    await settle();
    expect([data.country, data.title]).toEqual([undefined, "my own"]);
  });

  it("marks the row of a value the app writes while the list is open", async () => {
    const { input, data, shell } = await renderCity({ country: "BER" });
    const marked = () => shell.querySelector("[data-highlighted] .as-ref-item-id")?.textContent;
    input.focus();
    await settle();
    for (const [country, row] of [
      ["LYO", "LYO"],
      ["ZOE", undefined],
      ["BON", "BON"],
    ]) {
      data.country = country;
      await settle();
      expect(marked()).toBe(row);
    }
  });

  it("is a text input when its dictionary cannot be read", async () => {
    const { container, data } = await renderCity({}, { broken: true });
    const plain = control(container, "Country");
    expect(plain.getAttribute("role")).toBeNull();
    await type(plain, "XYZ");
    expect(data.country).toBe("XYZ");
  });

  it("offers a place for another picker, which commits through this one", async () => {
    const { clientFactory } = dictionary();
    const { def, formData } = cityForm();
    function CityRef(props: AsRefProps) {
      return (
        <AsRef
          {...props}
          renderTrailing={({ selectItem, focus }) => (
            <button
              type="button"
              onClick={() => {
                selectItem(CITIES[2]!);
                focus();
              }}
            >
              Other
            </button>
          )}
          renderListEnd={() => <p>See all</p>}
        />
      );
    }
    const { container } = await render(
      <AsForm
        def={def}
        formData={formData}
        types={{ ...types, ref: CityRef }}
        clientFactory={clientFactory}
      />,
    );
    await settle();
    await click(button(container, "Other"));
    const input = control(container, "Country");
    expect(document.activeElement).toBe(input);
    expect(input.getAttribute("aria-expanded")).toBe("false");
    expect(formData.value).toMatchObject({ country: "LYO", title: "Lyon" });
    press(input, "ArrowDown");
    await settle();
    expect(container.querySelector(".as-ref-content p")!.textContent).toBe("See all");
  });

  // WHY: the picker made for the new definition read the props of the one before.
  it("reads the dictionary of the definition the form gets", async () => {
    const { clientFactory } = dictionary();
    const asked: string[] = [];
    const factory = ((url: string) => {
      asked.push(url);
      return (clientFactory as (url: string) => object)(url);
    }) as unknown as ClientFactory;
    const { def, formData } = cityForm();
    const { def: next } = cityForm();
    next.fields.find((f) => f.path === "country")!.valueHelpInfo!.url = "/towns";
    const page = (of: FormDef) => (
      <AsForm def={of} formData={formData} types={types} clientFactory={factory} />
    );
    const { rerender } = await render(page(def));
    await rerender(page(next));
    await settle();
    expect(asked).toEqual(["/cities", "/towns"]);
  });

  it("asks for its dictionary once in StrictMode, and for nothing after it is gone", async () => {
    const { clientFactory, meta, query } = dictionary();
    const { def, formData } = cityForm();
    let leave!: () => void;
    function Page() {
      const [shown, setShown] = useState(true);
      leave = () => setShown(false);
      return (
        shown && (
          <AsForm def={def} formData={formData} types={types} clientFactory={clientFactory} />
        )
      );
    }
    const { container } = await render(
      <StrictMode>
        <Page />
      </StrictMode>,
    );
    await settle();
    expect([meta.mock.calls.length, query.mock.calls.length]).toEqual([1, 1]);
    await type(control(container, "Country"), "bon");
    leave();
    await search();
    expect(query).toHaveBeenCalledTimes(1);
  });
});

// WHY: it asks nothing while it is hidden, so it stays loading, and the dialog kept the focus.
it("a hidden one before the first field does not keep the focus from it", async () => {
  const { meta, clientFactory } = dictionary();
  const { def, formData } = createAsFormDef(HiddenFirstForm);
  def.fields.find((f) => f.path === "shop")!.valueHelpInfo = { url: "/shops", targetField: "code" };
  const { container } = await render(
    <div role="dialog" tabIndex={-1}>
      <AsForm def={def} formData={formData} types={types} clientFactory={clientFactory} />
    </div>,
  );
  const dialog = container.querySelector<HTMLElement>("[role=dialog]")!;
  dialog.focus();
  focusFirstField(dialog);
  expect(meta).not.toHaveBeenCalled();
  expect(document.activeElement).toBe(control(container, "Weight"));
});

// WHY: the focus went into the first picker of a stored record, which then shows its code alone.
describe("the focus in a dialog that loads its record", () => {
  it.each<[string, Record<string, unknown>, string]>([
    ["past pickers that hold a value", { shop: "BER", country: "BON" }, "Title"],
    ["in an empty picker behind one", { shop: "BER" }, "Country"],
    ["in an empty picker that comes first", { country: "BON" }, "Shop"],
  ])("%s", async (_, value, focused) => {
    const { clientFactory } = dictionary();
    const { def, formData } = createAsFormDef(PickersFirstForm);
    for (const path of ["shop", "country"]) {
      def.fields.find((f) => f.path === path)!.valueHelpInfo = { url: path, targetField: "code" };
    }
    Object.assign(formData.value as object, value);
    const page = (isLoaded: boolean) => (
      <div role="dialog" tabIndex={-1}>
        {isLoaded && (
          <AsForm def={def} formData={formData} types={types} clientFactory={clientFactory} />
        )}
      </div>
    );
    const { container, rerender } = await render(page(false));
    const dialog = container.querySelector<HTMLElement>("[role=dialog]")!;
    dialog.focus();
    focusFirstField(dialog);
    await rerender(page(true));
    focusFirstField(dialog);
    await settle();
    expect(document.activeElement).toBe(control(container, focused));
    expect(container.querySelector(".as-ref-content")).toBeNull();
  });
});
