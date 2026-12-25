import {
  Component,
  memo,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { setValueHelpCacheTtl, type ClientFactory } from "@atscript/ui";
import { computed, reactive, ref } from "@atscript/ui-core/reactivity";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  AsForm,
  AsFormRoot,
  createAsFormDef,
  useAsCustomField,
  useAsForm,
  useAsFormDef,
  useAsFormState,
  useAsVisibleFields,
  type AsFormHandle,
  type AsFormState,
  type UseAsFormOptions,
} from "../index";
import { useTracked } from "../hooks/use-tracked";
import { TwoFieldsForm } from "./fixtures/forms.as";
import {
  CodeForm,
  FailingForm,
  LinesForm,
  PartsForm,
  PickForm,
  SwitchForm,
} from "./fixtures/throwing-forms.as";
import { types } from "./form-helpers";
import { button, click, control, field, render, section, settle, type } from "./helpers";

// A function of the app that throws in the first render of a component is an error of the page. Later
// the page keeps what that function said last, and reports the error once. All else goes on.

const reported: string[] = [];
beforeEach(() => {
  reported.length = 0;
  vi.stubGlobal("reportError", (error: Error) => reported.push(error.message));
  // The core tells what a computed value throws by itself.
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
const once = [expect.stringContaining("undefined")];

let form!: AsFormHandle<any>;
function Page({
  type: formType,
  data,
  children,
  ...options
}: Omit<Partial<UseAsFormOptions<any, any>>, "def"> & {
  type: any;
  data: any;
  children?: ReactNode;
}) {
  const { def, formData } = useAsFormDef(formType, { data });
  const handle = useAsForm<any, any>({ defaultOpenSections: true, def, formData, ...options });
  useEffect(() => {
    form = handle;
  }, [handle]);
  return <AsForm form={handle} types={types} renderAfter={() => children} />;
}
const now = () => form.getState().data as Record<string, any>;

describe("typing", () => {
  it("shows each letter while the hint of the field throws for them", async () => {
    const formContext = { countries: { NLD: { name: "Netherlands" } } };
    const { container } = await render(
      <Page type={CodeForm} data={{ code: "" }} formContext={formContext} />,
    );
    const input = control(container, "Code");
    for (const text of ["N", "NO", "NL"]) {
      await type(input, text);
      expect([input.value, now().code]).toEqual([text, text]);
      // The error of the field follows, too.
      expect(container.textContent!.includes("No such code")).toBe(text === "NO");
    }
    expect(reported).toEqual(once);
    await type(input, "NLD");
    expect(container.textContent).toContain("Country: Netherlands");
    await type(input, "NLDX");
    expect(container.textContent).toContain("Country: Netherlands");
    expect(reported).toEqual(once);
  });

  // WHY: after the second letter the field went back to what it said before the first.
  it.each([
    ["a submit", () => expect(form.submit().ok).toBe(false)],
    ["the server", () => form.setErrors({ code: "No such code" })],
  ])("the error of %s shows while the hint throws, and stays an edit", async (_of, refuse) => {
    const { container } = await render(
      <Page
        type={CodeForm}
        data={{ code: "" }}
        formContext={{ countries: { NLD: { name: "Netherlands" } } }}
        firstValidation="on-submit"
        trackChanges
      />,
    );
    const input = control(container, "Code");
    for (const text of ["N", "NO"]) await type(input, text);
    const shell = field(container, "Code");
    expect(shell.textContent).toContain("Modified");
    refuse();
    await settle();
    expect(shell.textContent).toContain("No such code");
    expect(shell.textContent).toContain("Modified");
    expect(input.getAttribute("aria-invalid")).toBe("true");
    await type(input, "NLD");
    expect(shell.textContent).toContain("Country: Netherlands");
    expect(shell.textContent).not.toContain("No such code");
    expect(reported).toEqual(once);
  });

  it("goes on in all fields after the function of one threw, also when the app renders", async () => {
    const page = (n: number) => <Page type={LinesForm} data={LINES} formContext={{ n }} />;
    const { container, rerender } = await render(page(0));
    await click(button(container, "Remove"));
    expect(reported).toEqual(once);
    for (const text of ["a", "ab"]) {
      const other = control(container, "First is a");
      await type(other, text);
      await rerender(page(text.length));
      expect([other.value, now().other]).toEqual([text, text]);
    }
    expect(container.textContent).toContain("First is a");
    expect(reported).toHaveLength(1);
  });

  it("in a control of the app's own, whose rule throws", async () => {
    function Own() {
      const [value, setValue] = useState("a");
      const { error, isDirty, onBlur } = useAsCustomField<string>({
        path: "own",
        value,
        onChange: setValue,
        rules: [(v) => (LIMITS[v] as { max: number }).max > 0 || "Too long"],
      });
      return (
        <>
          <input
            name="own"
            value={value}
            onChange={(event) => setValue(event.target.value)}
            onBlur={onBlur}
          />
          <output>{`${error} ${isDirty}`}</output>
        </>
      );
    }
    const { container } = await render(
      <Page type={TwoFieldsForm} data={{ first: "", second: "" }} firstValidation="on-change">
        <Own />
      </Page>,
    );
    const input = container.querySelector<HTMLInputElement>("input[name=own]")!;
    for (const text of ["ab", "abc"]) {
      await type(input, text);
      expect(input.value).toBe(text);
    }
    // By the control, and by the banner of the form, which has the errors of all: once each.
    expect(new Set(reported)).toEqual(new Set([expect.stringContaining("reading 'max'")]));
    await type(input, "long");
    expect(container.querySelector("output")!.textContent).toBe("Too long false");
  });
});
const LINES = { name: "n", other: "", lines: [{ product: "a" }] };
const LIMITS: Record<string, unknown> = { a: { max: 1 }, long: { max: 0 } };

// WHY: a label, a `hidden` or a rule that threw stopped the list of the errors for all fields.
it("the banner and the sections have the errors of now while functions throw", async () => {
  const data = {
    name: "",
    code: "a",
    rated: "y",
    box: { city: "" },
    place: { town: "a" },
  };
  const { def, formData } = createAsFormDef(FailingForm);
  Object.assign(formData, { value: data });
  function Own({ fails }: { fails: Record<string, boolean> }) {
    const own = useAsForm<any, any>({ def, formData, formContext: { fails } });
    useEffect(() => {
      form = own;
    }, [own]);
    return <AsForm form={own} types={types} />;
  }
  const page = (fails: Record<string, boolean>) => <Own fails={fails} />;
  const { container, rerender } = await render(page({}));
  const write = (next: Partial<typeof data>) => Object.assign(reactive(formData).value, next);
  const lines = () =>
    [...container.querySelectorAll(".as-form-error-list li")].map((line) => line.textContent);
  form.submit();
  await settle();
  expect(lines()).toEqual(["Name of : Name is missing", "City: City is missing"]);

  await rerender(page({ label: true, hidden: true }));
  write({ code: "", box: { city: "Bonn" } });
  await settle();
  expect(lines()).toEqual(["name: Name is missing", "Code: Code is missing"]);

  await rerender(page({ rule: true }));
  write({ code: "a", box: { city: "" }, place: { town: "" } });
  await settle();
  expect(lines()).toEqual(["Name of : Name is missing", "City: City is missing"]);
  const place = section(container, "Place");
  expect(place.textContent).toContain("Town is missing");
  await click(place.querySelector("summary"));
  expect(place.querySelector(".as-collapsible-error-badge")!.textContent).toBe("1");
  // By the field, and by the form, which has the errors of all: once each.
  expect(new Set(reported)).toEqual(new Set(["no label", "no answer", "no rates"]));
});

// WHY: the error of a text stopped the core in the middle of what the user did.
describe("an action is done to its end", () => {
  it("a row removed: `onChange` hears of it, and later rows show", async () => {
    const onChange = vi.fn();
    const { container } = await render(<Page type={LinesForm} data={LINES} onChange={onChange} />);
    await click(button(container, "Remove"));
    expect(onChange.mock.calls.map(([what]) => what)).toEqual(["array-remove"]);
    form.rebaseOnto(LINES);
    (reactive(form.getState().data) as typeof LINES).lines.length = 0;
    await click(button(container, "Add item"));
    await type(control(container, "Product"), "x");
    expect(container.textContent).toContain("First is x");
    expect(reported).toEqual(once);
  });

  it("a pick: it fills the other field, and `onChange` hears of it", async () => {
    setValueHelpCacheTtl(-1);
    const { def, formData } = createAsFormDef(PickForm);
    const country = def.fields.find(({ path }) => path === "country")!;
    country.valueHelpInfo = {
      url: "/countries",
      targetField: "code",
      fill: [{ local: "title", target: "name" }],
    } as never;
    const clientFactory = (() => ({
      meta: async () => META,
      query: async () => [{ code: "BON", name: "Bonn" }],
    })) as unknown as ClientFactory;
    const onChange = vi.fn();
    const { container } = await render(
      <AsForm
        def={def}
        formData={formData as { value: any }}
        types={types}
        clientFactory={clientFactory}
        onChange={onChange}
        formContext={{ rates: { undefined: { label: "none" } } }}
      />,
    );
    await click(control(container, "Country"));
    await vi.waitFor(() => {
      const option = [...document.querySelectorAll("[role=option]")].find((element) =>
        element.textContent!.includes("Bonn"),
      );
      return click(option);
    });
    const { value } = reactive(formData) as { value: unknown };
    expect(value).toMatchObject({ country: "BON", title: "Bonn" });
    expect(onChange).toHaveBeenCalled();
    expect(control(container, "Title").value).toBe("Bonn");
    expect(container.textContent).toContain("Rate of none");
    expect(reported).toEqual(once);
  });

  it("a variant switched, an optional object switched off", async () => {
    const onChange = vi.fn();
    const data = { first: "", second: "", gift: { text: "book" }, payment: { card: "12" } };
    const { container } = await render(
      <Page type={SwitchForm} data={data} onChange={onChange} optionalMode="technical" />,
    );
    await click(section(container, "Payment").querySelector(".as-variant-trigger"));
    await vi.waitFor(() => {
      const items = [...document.querySelectorAll(".as-dropdown-item")];
      return click(items.find((item) => item.textContent!.includes("Cash")));
    });
    expect(now().payment).not.toHaveProperty("card");
    expect(control(container, "Amount")).toBeTruthy();
    form.getState();
    const calls = onChange.mock.calls.length;
    expect(calls).toBeGreaterThan(0);
    await click(section(container, "Gift").querySelector("summary button, .as-field-remove-btn"));
    expect(now().gift).toBeUndefined();
    expect(onChange.mock.calls.length).toBeGreaterThan(calls);
    expect(container.textContent).toContain("Ends 2");
    expect(container.textContent).toContain("Gift book");
    expect(reported).toHaveLength(2);
  });
});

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

describe("only what throws stays as it was", () => {
  const FROM = {
    id: "a",
    name: "Ann",
    extra: "",
    secret: "",
    isLocked: false,
    isFixed: false,
    names: ["Ann"],
  };
  const formContext = { records: { a: { label: "A" }, c: { label: "C" } } };
  const parts = (data: any, children?: ReactNode) => (
    <Page
      type={PartsForm}
      data={data}
      formContext={formContext}
      firstValidation="on-change"
      children={children}
    />
  );

  it("of a field: its value, options, error and state are the new ones", async () => {
    const { container, rerender } = await render(parts(FROM));
    const to = { ...FROM, id: "b", name: "Bob", names: ["Rex"] };
    await rerender(parts(to));
    const shell = () => field(container, "Name of A");
    expect([...shell().querySelectorAll("option")].map((o) => o.textContent)).toContain("Rex");
    expect(shell().textContent).toContain("Unknown");
    await rerender(parts({ ...to, isLocked: true }));
    expect(shell().querySelector("select")!.disabled).toBe(true);
    // The title of the form, and the label.
    expect(reported).toHaveLength(3);
    await rerender(parts({ ...to, id: "c", isFixed: true }));
    expect(field(container, "Name of C").querySelector("select")).toBeNull();
    expect(container.textContent).toContain("Record C");
    expect(reported).toHaveLength(3);
  });

  it("of the state of a form: a selector for several parts, and the whole", async () => {
    const both = (state: AsFormState) => ({ name: (state.data as any).name, title: state.title });
    const Selected = () => <output>{JSON.stringify(useAsFormState(both))}</output>;
    const Inline = () => (
      <output>
        {JSON.stringify(
          useAsFormState((state) => ({ name: (state.data as any).name, title: state.title })),
        )}
      </output>
    );
    const Whole = () => {
      const { data, title } = useAsFormState();
      return <output>{JSON.stringify({ name: (data as any).name, title })}</output>;
    };
    const children = [<Selected key={1} />, <Inline key={2} />, <Whole key={3} />];
    const { container, rerender } = await render(parts(FROM, children));
    const said = () => [...container.querySelectorAll("output")].map((o) => o.textContent);
    for (const name of ["Bob", "Bo"]) {
      await rerender(parts({ ...FROM, id: "b", name }, children));
      expect(said()).toEqual(Array(3).fill(JSON.stringify({ name, title: "Record A" })));
    }
    await rerender(parts({ ...FROM, id: "c", name: "Cy" }, children));
    expect(said()).toEqual(Array(3).fill(JSON.stringify({ name: "Cy", title: "Record C" })));
  });

  it("of the visible fields: the others come and go", async () => {
    const Visible = ({ fields }: { fields: any }) => (
      <output>
        {useAsVisibleFields(fields)
          .map(({ name }) => name)
          .join()}
      </output>
    );
    const { fields } = createAsFormDef(PartsForm).def;
    const some = fields.filter(({ name }) => ["id", "extra", "secret"].includes(name));
    const page = (data: any) => (
      <VisiblePage data={data} context={formContext}>
        <Visible fields={some} />
      </VisiblePage>
    );
    const { container, rerender } = await render(page(FROM));
    expect(container.textContent).toBe("id,extra,secret");
    await rerender(page({ ...FROM, id: "b", isLocked: true }));
    expect(container.textContent).toBe("id,extra");
    expect(reported).toEqual(once);
  });
});

function VisiblePage({
  data,
  context,
  children,
}: {
  data: any;
  context: any;
  children: ReactNode;
}) {
  const { def, formData } = useAsFormDef(PartsForm, { data });
  return (
    <AsFormRoot form={useAsForm<any, any>({ def, formData, formContext: context })}>
      {children}
    </AsFormRoot>
  );
}

describe("a selector", () => {
  const FIXED = { first: "a", second: "x" };
  type Lookup = Record<string, { label: string }>;
  const Quiet = memo(({ read }: { read: (state: any) => string }) => useAsFormState(read));
  const Loud = ({ lookup }: { lookup: Lookup }) =>
    useAsFormState((state) => lookup[(state.data as typeof FIXED).first]!.label);
  const quiet = vi.fn((state: { data: any }) => state.data.second);
  let renders = 0;
  function Selectors({ lookup, data = FIXED }: { lookup: Lookup; data?: typeof FIXED }) {
    const { def, formData } = useAsFormDef(TwoFieldsForm, { data: data as never });
    useLayoutEffect(() => void renders++);
    return (
      <AsFormRoot form={useAsForm<any>({ def, formData })}>
        <Quiet read={quiet} />
        <Loud lookup={lookup} />
      </AsFormRoot>
    );
  }

  it("keeps its last value while it throws, and reports it once, however often it renders", async () => {
    const { container, rerender } = await render(<Selectors lookup={{ a: { label: "One" } }} />);
    expect(container.textContent).toBe("xOne");
    quiet.mockClear();
    renders = 0;
    for (let i = 0; i < 3; i++) await rerender(<Selectors lookup={{}} />);
    expect(container.textContent).toBe("xOne");
    expect(reported).toEqual(once);
    expect(renders).toBe(3);
    await rerender(<Selectors lookup={{ a: { label: "Two" } }} />);
    expect(container.textContent).toBe("xTwo");
    await rerender(<Selectors lookup={{}} />);
    expect(reported).toEqual(once);
    // It makes no other compute again.
    expect(quiet).not.toHaveBeenCalled();
  });

  it("another computed that throws at its first read: its last value stays", async () => {
    const at = ref("a");
    function Computed({ lookup }: { lookup: Partial<Lookup> }) {
      const source = useMemo(() => computed(() => lookup[at.value]!.label), [lookup]);
      return String(useTracked(source));
    }
    const { container, rerender } = await render(<Computed lookup={{ a: { label: "One" } }} />);
    await rerender(<Computed lookup={{}} />);
    expect(container.textContent).toBe("One");
    at.value = "b";
    await settle();
    expect(container.textContent).toBe("One");
    expect(reported).toEqual(once);
    await rerender(<Computed lookup={{ b: { label: "Two" } }} />);
    expect(container.textContent).toBe("Two");
  });

  it("reports nothing for a lookup and data that come together", async () => {
    const { container, rerender } = await render(<Selectors lookup={{ a: { label: "One" } }} />);
    for (const id of ["b", "c"]) {
      const data = { first: id, second: "x" };
      await rerender(<Selectors lookup={{ [id]: { label: `Of ${id}` } }} data={data} />);
      expect(container.textContent).toBe(`xOf ${id}`);
    }
    expect(reported).toEqual([]);
  });

  it("that throws in its first render is an error of the page", async () => {
    vi.unstubAllGlobals();
    const { container } = await render(
      <Boundary>
        <Selectors lookup={{}} />
      </Boundary>,
    );
    expect(container.textContent).toBe("failed");
  });
});

class Boundary extends Component<{ children: ReactNode }> {
  override state = { failed: false };
  static getDerivedStateFromError = () => ({ failed: true });
  override render() {
    return this.state.failed ? "failed" : this.props.children;
  }
}

it.each([PartsForm, LinesForm])(
  "a form that throws from the start is an error of the page",
  async (formType) => {
    vi.unstubAllGlobals();
    const { container } = await render(
      <Boundary>
        <Page
          type={formType}
          data={{ id: "a", names: [], lines: [] }}
          formContext={{ records: {} }}
        />
      </Boundary>,
    );
    expect(container.textContent).toBe("failed");
  },
);

it("a context without what the page shows: the page stays, says so once, and recovers", async () => {
  const data = { id: "a", name: "Ann", names: ["Ann"] };
  const page = (records: Record<string, unknown>) => (
    <Page type={PartsForm} data={data} formContext={{ records }} />
  );
  const { container, rerender } = await render(page({ a: { label: "A" } }));
  await rerender(page({}));
  await rerender(page({ b: { label: "B" } }));
  expect(container.textContent).toContain("Record A");
  expect(container.textContent).toContain("Name of A");
  const { length } = reported;
  expect(length).toBeGreaterThan(0);
  expect(new Set(reported).size).toBeLessThanOrEqual(2);
  await rerender(page({ a: { label: "New" } }));
  expect(container.textContent).toContain("Record New");
  expect(container.textContent).toContain("Name of New");
  expect(reported).toHaveLength(length);
});

it("a lookup the app fetches after the pick shows when it comes", async () => {
  function Late() {
    const [records, setRecords] = useState<Record<string, unknown>>({ a: { label: "A" } });
    const onChange = (_what: string, path: string, value: unknown) => {
      if (path !== "id") return;
      setTimeout(() => setRecords({ [String(value)]: { label: "Late" } }), 5);
    };
    return (
      <Page
        type={PartsForm}
        data={START}
        formContext={{ records }}
        onChange={onChange}
        trackChanges
      />
    );
  }
  const { container } = await render(<Late />);
  const id = control(container, "Id");
  await type(id, "b");
  expect(container.textContent).toContain("Name of A");
  id.blur();
  await vi.waitFor(() => expect(container.textContent).toContain("Name of Late"));
  await settle();
  expect(now()).toMatchObject({ id: "b", name: "Ann" });
});
const START = { id: "a", name: "Ann", names: ["Ann"] };
