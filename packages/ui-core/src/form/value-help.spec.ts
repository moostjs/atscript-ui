import {
  getMetaEntry,
  resetMetaCache,
  setMetaCacheMaxEntries,
  setValueHelpCacheTtl,
  type FormFieldDef,
} from "@atscript/ui";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ref } from "vue";
import {
  CITIES,
  cityClient,
  fieldOf,
  root,
  texts,
  tripForm,
  type Trip,
} from "../__tests__/form-helpers";
import type { Form } from "./create-form";
import { focusQuietly } from "./focus";
import { createRefPicker, type RefPickerProps } from "./ref-picker";
import { createValueHelp } from "./value-help";
import { createValueHelpOptions } from "./value-help-options";

beforeEach(() => {
  vi.useFakeTimers();
  setValueHelpCacheTtl(0);
});
afterEach(() => {
  setMetaCacheMaxEntries();
  resetMetaCache();
  setValueHelpCacheTtl(5000);
  vi.useRealTimers();
});
const settled = () => vi.advanceTimersByTimeAsync(0);

/** The `city` field of a trip, with a client of its dictionary. */
function city(value: Partial<Trip> = {}, client = cityClient()) {
  const { form, data, def } = tripForm(value);
  form.start();
  const field = fieldOf(def, "city") as FormFieldDef;
  const model = {
    get value() {
      return data.value.city as unknown;
    },
    set value(v) {
      data.value.city = v as string;
    },
  };
  const env = { texts, clientFactory: client.clientFactory };
  return { form: form as unknown as Form, data, info: field.valueHelpInfo!, model, env, ...client };
}

/** The text a query searched for, wherever its filter has it. */
const asked = (query: { mock: { calls: unknown[][] } }) =>
  query.mock.calls.map(([q]) => JSON.stringify(q));

describe("createValueHelp", () => {
  function setup(value?: Partial<Trip>, client?: ReturnType<typeof cityClient>) {
    const c = city(value, client);
    const open = ref(false);
    const help = createValueHelp(
      c.form.handle,
      root,
      { info: c.info, model: c.model, onBlur: () => {}, open },
      c.env,
    );
    return { ...c, open, help };
  }

  it("asks nothing until it starts; started, stopped and started it asks once", async () => {
    const { help, meta, query } = setup();
    await settled();
    expect(meta).not.toHaveBeenCalled();
    help.start()();
    const stop = help.start();
    await settled();
    expect([meta.mock.calls.length, query.mock.calls.length]).toEqual([1, 1]);
    expect(help.status.value).toBe("ready");
    expect(help.results.value).toHaveLength(3);
    stop();
  });

  it("an answer that comes while it is stopped is used at the next start", async () => {
    const { help, query } = setup();
    help.start()();
    await settled();
    expect(query).not.toHaveBeenCalled();
    help.start();
    await settled();
    expect(help.results.value).toHaveLength(3);
  });

  it("typing searches once it pauses, and only the last answer shows", async () => {
    const answers: ((rows: unknown[]) => void)[] = [];
    const query = vi.fn((_q: unknown) => new Promise<unknown[]>((done) => answers.push(done)));
    const { help } = setup({}, cityClient(query));
    help.start();
    await settled();
    answers[0]!(CITIES);
    await settled();
    help.searchText.value = "b";
    await vi.advanceTimersByTimeAsync(299);
    help.searchText.value = "bo";
    await vi.advanceTimersByTimeAsync(300);
    expect(query).toHaveBeenCalledTimes(2);
    help.searchText.value = "bon";
    await vi.advanceTimersByTimeAsync(300);
    expect(query).toHaveBeenCalledTimes(3);
    answers[2]!([CITIES[1]]);
    await settled();
    answers[1]!([CITIES[0]]);
    await settled();
    expect(help.results.value).toEqual([CITIES[1]]);
  });

  it("`failed` from a search that is not answered to the next one that is", async () => {
    const query = vi.fn(async (_q: unknown): Promise<unknown[]> => CITIES);
    const { help } = setup({}, cityClient(query));
    help.start();
    await settled();
    expect(help.failed.value).toBe(false);
    query.mockRejectedValueOnce(new Error("offline"));
    help.searchText.value = "bon";
    help.searchNow();
    await settled();
    expect([help.failed.value, help.results.value, help.pending.value]).toEqual([true, [], false]);
    help.searchNow();
    await settled();
    expect([help.failed.value, help.results.value.length]).toEqual([false, 3]);
  });

  it("no search waits after the stop; the next start asks it", async () => {
    const { help, query } = setup();
    const stop = help.start();
    await settled();
    help.searchText.value = "bon";
    await settled();
    stop();
    expect(vi.getTimerCount()).toBe(0);
    await vi.advanceTimersByTimeAsync(1000);
    expect(query).toHaveBeenCalledTimes(1);
    help.start();
    await vi.advanceTimersByTimeAsync(300);
    expect(query).toHaveBeenCalledTimes(2);
  });

  it("`ask: false` asks no rows before `kickoff()`, also in another locale", async () => {
    const { form, info, model, env, query } = city();
    const locale = ref("en");
    const help = createValueHelp(
      form.handle,
      root,
      { info, model, onBlur: () => {} },
      { ...env, texts: { ...texts, locale: () => locale.value } },
    );
    help.start({ ask: false });
    await settled();
    locale.value = "de";
    await settled();
    expect(query).not.toHaveBeenCalled();
    expect(help.status.value).toBe("loading");
    void help.kickoff();
    await settled();
    expect(query).toHaveBeenCalledOnce();
    locale.value = "en";
    await settled();
    expect(query).toHaveBeenCalledTimes(2);
  });

  it("`hold: false` leaves the dictionary free to go from the cache", async () => {
    setMetaCacheMaxEntries(1);
    for (const [hold, kept] of [
      [true, true],
      [false, false],
    ] as const) {
      const { help, info, clientFactory } = setup();
      const stop = help.start({ hold });
      const entry = getMetaEntry(info.url, clientFactory);
      getMetaEntry("/other", clientFactory);
      getMetaEntry("/another", clientFactory);
      expect(getMetaEntry(info.url, clientFactory) === entry).toBe(kept);
      stop();
      resetMetaCache();
    }
  });

  it("a changed host value narrows the next open", async () => {
    const { help, data, open, query } = setup();
    help.start();
    await settled();
    data.value.country = "FR";
    await settled();
    expect(query).toHaveBeenCalledTimes(1);
    open.value = true;
    await settled();
    expect(asked(query)[1]).toContain('"FR"');
  });

  it("a pick fills, a clear takes the fill back", async () => {
    const { help, data } = setup();
    help.start();
    await settled();
    help.selectItem(CITIES[1]!);
    expect(data.value).toMatchObject({ city: "BON", cityName: "Bonn" });
    help.clear();
    expect(data.value.city).toBeUndefined();
    expect(data.value.cityName).toBeUndefined();
  });

  it("a row without the field of a fill leaves what was stored, and takes back an earlier fill", async () => {
    const { help, data } = setup({ cityName: "Stored" });
    help.start();
    await settled();
    help.selectItem({ code: "BER" });
    expect(data.value).toMatchObject({ city: "BER", cityName: "Stored" });
    help.selectItem(CITIES[1]!);
    expect(data.value.cityName).toBe("Bonn");
    help.selectItem({ code: "BER" });
    expect(data.value.cityName).toBeUndefined();
    help.selectItem({ code: "BER", name: null });
    expect(data.value.cityName).toBeNull();
  });
});

describe("createValueHelpOptions", () => {
  it("lists the dictionary, the value it does not hold first; a pick fills", async () => {
    const c = city({ city: "XXX" });
    const list = createValueHelpOptions(
      c.form.handle,
      root,
      { info: c.info, model: c.model, onBlur: () => {} },
      c.env,
    );
    expect(list.options.value.map((o) => (o as { value: unknown }).value)).toEqual(["XXX"]);
    list.start()();
    list.start();
    await settled();
    expect(list.options.value).toHaveLength(4);
    expect(list.overflow.value).toBe(false);
    list.pick("LYO");
    expect(c.data.value).toMatchObject({ city: "LYO", cityName: "Lyon" });
  });
});

describe("createRefPicker", () => {
  function setup(value?: Partial<Trip>, props: Partial<RefPickerProps> = {}) {
    const c = city(value);
    const onBlur = vi.fn();
    const picker = createRefPicker(
      c.form.handle,
      root,
      {
        valueHelp: c.info,
        model: c.model,
        onBlur,
        displayText: () => (c.data.value.city ? `<${c.data.value.city}>` : ""),
        emptiedValue: undefined,
        ...props,
      },
      c.env,
    );
    return { ...c, picker, onBlur };
  }

  it("shows the value's text, the code while focused, and the text again", async () => {
    const { picker, onBlur } = setup({ city: "BER" });
    picker.start()();
    picker.start();
    await settled();
    expect(picker.ready.value).toBe(true);
    expect(picker.inputText.value).toBe("<BER>");
    picker.onFocus();
    expect([picker.inputText.value, picker.open.value]).toEqual(["BER", true]);
    picker.open.value = false;
    picker.onBlur();
    expect(picker.inputText.value).toBe("<BER>");
    expect(onBlur).toHaveBeenCalledOnce();
    const input = document.createElement("input");
    document.body.append(input);
    input.addEventListener("focus", picker.onFocus);
    focusQuietly(input);
    expect([picker.inputText.value, picker.open.value]).toEqual(["BER", false]);
    input.remove();
  });

  it("a search leaves the selected row as it was; closing drops the search", async () => {
    const { picker, query } = setup({ city: "BER" });
    picker.start();
    await settled();
    expect(picker.selectedKey.value).toBe("BER");
    picker.onFocus();
    query.mockResolvedValue([CITIES[1]]);
    picker.onType("bon");
    await vi.advanceTimersByTimeAsync(300);
    expect(picker.help!.results.value).toEqual([CITIES[1]]);
    expect(picker.selectedKey.value).toBe("BER");
    expect(picker.showClear.value).toBe(true);
    picker.close();
    await settled();
    expect(picker.help!.searchText.value).toBe("");
  });

  it("a value written from outside shows, also one written while it was stopped", async () => {
    const { picker, data } = setup();
    const stop = picker.start();
    data.value.city = "BON";
    await settled();
    expect(picker.inputText.value).toBe("<BON>");
    stop();
    data.value.city = "LYO";
    await settled();
    expect(picker.inputText.value).toBe("<BON>");
    picker.start();
    expect(picker.inputText.value).toBe("<LYO>");
  });

  it("× empties the field", async () => {
    const { picker, data } = setup({ city: "BER" });
    picker.start();
    await settled();
    expect(picker.showClear.value).toBe(true);
    picker.clear();
    expect(data.value.city).toBeUndefined();
    expect([picker.inputText.value, picker.showClear.value]).toEqual(["", false]);
  });

  it("read-only it stays closed; without a binding it is a text input", () => {
    const readonly = setup({ city: "BER" }, { readonly: true });
    readonly.picker.start();
    readonly.picker.onFocus();
    expect([readonly.picker.open.value, readonly.picker.showClear.value]).toEqual([false, false]);
    expect(setup({}, { valueHelp: undefined }).picker.fallback.value).toBe(true);
  });
});
