import { Component, memo, StrictMode, useEffect, useState, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  AsForm,
  AsFormRoot,
  useAsCustomField,
  useAsForm,
  useAsFormDef,
  useAsFormState,
  type AsFormHandle,
} from "../index";
import { TwoFieldsForm } from "./fixtures/forms.as";
import { RecordForm, RecordRows } from "./fixtures/one-snapshot-forms.as";
import { types } from "./form-helpers";
import { control, field, render, type } from "./helpers";

// An app changes two things in one update that belong together: the data, and what a function looks
// a value of it up in. No function may take the page away because it met one of them alone.

afterEach(() => vi.restoreAllMocks());

interface Given {
  data: any;
  context: { records: Record<string, unknown> };
}
const record = (label: string, name: string, rate: number) => ({ label, names: [name], rate });
const ann = record("Person", "Ann", 2);
const rex = record("Dog", "Rex", 10);
const FROM: Given = { data: { id: "a", name: "Ann", price: 3 }, context: { records: { a: ann } } };
const TO: Record<string, Given> = {
  "a record that is added": {
    data: { id: "b", name: "Rex", price: 5 },
    context: { records: { a: ann, b: rex } },
  },
  "one that replaces the last": {
    data: { id: "b", name: "Rex", price: 5 },
    context: { records: { b: rex } },
  },
};

let form!: AsFormHandle<any>;
function useHandle(handle: AsFormHandle<any>) {
  useEffect(() => {
    form = handle;
  }, [handle]);
}

/** `useAsFormDef` in the component around the form: the effects of the form run first. */
function Around({ data, context }: Given) {
  const { def, formData } = useAsFormDef(RecordForm, { data });
  return (
    <AsForm
      def={def}
      formData={formData}
      formContext={context}
      types={types}
      trackChanges
      renderAfter={(state) => {
        form = state.form;
        return null;
      }}
    />
  );
}

/** Both hooks in one component: those of the data run first. */
function Beside({ data, context }: Given) {
  const { def, formData } = useAsFormDef(RecordForm, { data });
  const handle = useAsForm<any>({ def, formData, formContext: context, trackChanges: true });
  useHandle(handle);
  return <AsForm form={handle} types={types} />;
}

/** The first record is the data, a later one is handed to the form in an effect. */
function Rebased({ data, context }: Given) {
  const [first] = useState(data);
  const { def, formData } = useAsFormDef(RecordForm, { data: first });
  const handle = useAsForm<any>({ def, formData, formContext: context, trackChanges: true });
  useEffect(() => {
    if (data !== first) handle.rebaseOnto(data);
  }, [handle, data, first]);
  useHandle(handle);
  return <AsForm form={handle} types={types} />;
}

const strict = (node: ReactNode) => <StrictMode>{node}</StrictMode>;
const plain = (node: ReactNode) => node;

describe.each(Object.entries({ Around, Beside, Rebased }))(
  "data and context at once: %s",
  (_, Page) => {
    it.each(Object.keys(TO))("%s", async (name) => {
      for (const wrap of [plain, strict]) {
        const { container, rerender, unmount } = await render(wrap(<Page {...FROM} />));
        expect(container.textContent).toContain("Record Person");
        await rerender(wrap(<Page {...TO[name]!} />));
        expect(container.textContent).toContain("Record Dog");
        expect(container.textContent).toContain("Save Dog");
        expect(field(container, "Dog").querySelector("select")!.value).toBe("Rex");
        expect(form.getState().data).toEqual({ id: "b", name: "Rex", price: 5, total: 50 });
        expect(form.submit().ok).toBe(true);
        unmount();
      }
    });
  },
);

it("new data of an untouched form is what it compares with, also when a function met the last", async () => {
  const { rerender } = await render(<Around {...FROM} />);
  await rerender(<Around {...TO["one that replaces the last"]!} />);
  // What the form computes itself counts as a change, as in a form just opened.
  expect(form.getPatch()).toEqual({ total: 50 });
});

it("rebaseOnto and another context in one event", async () => {
  function Page({ context }: Given) {
    const { def, formData } = useAsFormDef(RecordForm, { data: FROM.data });
    const handle = useAsForm<any>({ def, formData, formContext: context, trackChanges: true });
    useHandle(handle);
    return <AsForm form={handle} types={types} />;
  }
  const { container, rerender } = await render(<Page {...FROM} />);
  const { data, context } = TO["one that replaces the last"]!;
  form.rebaseOnto(data);
  await rerender(<Page data={data} context={context} />);
  expect(container.textContent).toContain("Record Dog");
  expect(form.getState().data).toMatchObject({ ...data, total: 50 });
});

// `reset()` writes field by field, and the context of a new form has no record of the last one.
it("reset, and another context in one event", async () => {
  const { container, rerender } = await render(<Beside {...FROM} />);
  const isReset = form.reset();
  await rerender(<Beside {...FROM} context={{ records: { "": record("Nobody", "", 1) } }} />);
  await isReset;
  expect(container.textContent).toContain("Record Nobody");
  expect(form.getState().data).toEqual({ id: "", name: "", price: 0, total: 0 });
});

it("revert, and another context in one event", async () => {
  const only = (records: Given["context"]["records"]) => <Beside {...FROM} context={{ records }} />;
  const { container, rerender } = await render(only({ a: ann, b: rex }));
  await type(control(container, "Id"), "b");
  await rerender(only({ b: rex }));
  expect(container.textContent).toContain("Record Dog");
  const isReverted = form.revert();
  await rerender(only({ a: ann }));
  await isReverted;
  expect(container.textContent).toContain("Record Person");
  expect(form.getState().data).toMatchObject(FROM.data);
  expect(form.getPatch()).toEqual({ total: 6 });
});

// Who types cannot wait for the app: the error goes to the console, the page stays.
it("an edit that makes a function throw keeps the last text until one that does not", async () => {
  const thrown: string[] = [];
  const onError = (event: ErrorEvent) => {
    event.preventDefault();
    thrown.push(event.message);
  };
  window.addEventListener("error", onError);
  vi.spyOn(console, "error").mockImplementation(() => {});
  const { container } = await render(
    <Beside {...FROM} context={{ records: { a: ann, bc: rex } }} />,
  );
  await type(control(container, "Id"), "b");
  expect(thrown.join()).toContain("undefined");
  expect(container.textContent).toContain("Record Person");
  await type(control(container, "Id"), "bc");
  expect(container.textContent).toContain("Record Dog");
  window.removeEventListener("error", onError);
});

it("rows that come, go and are others", async () => {
  function Page({ data, context }: Given) {
    const { def, formData } = useAsFormDef(RecordRows, { data });
    return (
      <AsForm
        def={def}
        formData={formData}
        formContext={context}
        types={types}
        defaultOpenSections
      />
    );
  }
  const given = (...ids: string[]): Given => ({
    data: { rows: ids.map((id) => ({ id })) },
    context: { records: Object.fromEntries(ids.map((id) => [id, { label: `Label ${id}` }])) },
  });
  const { container, rerender } = await render(<Page {...given("a")} />);
  for (const ids of [["a", "b"], ["b"], ["c", "d"], []]) {
    await rerender(<Page {...given(...ids)} />);
    const labels = [...container.querySelectorAll(".as-field-label")].map((l) => l.textContent);
    expect(labels).toEqual(ids.map((id) => `Label ${id}`));
  }
});

it("a function given to useAsFormState reads the lookup of its render", async () => {
  const seen: string[] = [];
  function Page({ data, context }: Given) {
    const { def, formData } = useAsFormDef(TwoFieldsForm, { data });
    const handle = useAsForm<any>({ def, formData });
    const label = useAsFormState(
      (state) => (context.records[state.data.first] as typeof ann).label,
      handle,
    );
    useEffect(() => {
      seen.push(label);
    });
    return <AsForm form={handle} types={types} renderAfter={() => <output>{label}</output>} />;
  }
  const given = (first: string, records: Record<string, unknown>): Given => ({
    data: { first, second: "" },
    context: { records },
  });
  const log = vi.spyOn(console, "error");
  const { container, rerender } = await render(<Page {...given("a", { a: ann })} />);
  // The same text: the function of the last render throws, and that is no error of the page.
  await rerender(<Page {...given("c", { c: ann })} />);
  expect(container.querySelector("output")!.textContent).toBe("Person");
  expect(log).not.toHaveBeenCalled();
  await rerender(<Page {...given("b", { b: rex })} />);
  expect(container.querySelector("output")!.textContent).toBe("Dog");
  await rerender(<Page {...given("a", { a: ann })} />);
  expect(container.querySelector("output")!.textContent).toBe("Person");
  expect(new Set(seen)).toEqual(new Set(["Person", "Dog"]));
});

// Compiled, the function is the same one, and the component fails. Else it is another at each render,
// which gets the last title: Vue throws the error of a computed once.
it("what the form throws for good is told, also to a function written in the component", async () => {
  const Title = () => <output>{useAsFormState((state) => state.title)}</output>;
  function Page({ context }: Pick<Given, "context">) {
    const { def, formData } = useAsFormDef(RecordForm, { data: FROM.data });
    const handle = useAsForm<any>({ def, formData, formContext: context });
    return (
      <AsFormRoot form={handle}>
        <ErrorBoundary>
          <Title />
        </ErrorBoundary>
      </AsFormRoot>
    );
  }
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const { container, rerender } = await render(<Page context={FROM.context} />);
  expect(container.textContent).toBe("Record Person");
  await rerender(<Page context={{ records: { a: ann, b: rex } }} />);
  expect(log).not.toHaveBeenCalled();
  await rerender(<Page context={{ records: {} }} />);
  expect(log.mock.calls.flat().join()).toContain("reading 'label'");
});

it("one that throws makes no other compute again", async () => {
  const quiet = vi.fn((state: { data: any }) => state.data.second);
  function Page({ lookup, id }: { lookup: Record<string, { label: string }>; id: number }) {
    const { def, formData } = useAsFormDef(TwoFieldsForm, { data: FIXED });
    const handle = useAsForm<any>({ def, formData });
    return (
      <AsFormRoot form={handle} types={types}>
        <Quiet read={quiet} />
        <ErrorBoundary key={id}>
          <Loud lookup={lookup} />
        </ErrorBoundary>
      </AsFormRoot>
    );
  }
  vi.spyOn(console, "error").mockImplementation(() => {});
  const { container, rerender } = await render(<Page id={1} lookup={{ a: { label: "One" } }} />);
  expect(container.textContent).toBe("xOne");
  quiet.mockClear();
  await rerender(<Page id={1} lookup={{}} />);
  expect(container.textContent).toBe("xfailed");
  await rerender(<Page id={2} lookup={{ a: { label: "Two" } }} />);
  expect(container.textContent).toBe("xTwo");
  expect(quiet).not.toHaveBeenCalled();
});
const FIXED = { first: "a", second: "x" };
const Quiet = memo(({ read }: { read: (state: any) => string }) => useAsFormState(read));
function Loud({ lookup }: { lookup: Record<string, { label: string }> }) {
  return useAsFormState((state) => lookup[(state.data as typeof FIXED).first]!.label);
}
class ErrorBoundary extends Component<{ children: ReactNode }> {
  override state = { failed: false };
  static getDerivedStateFromError = () => ({ failed: true });
  override render() {
    return this.state.failed ? "failed" : this.props.children;
  }
}

it("a render prop reads the lookup of the data from the state of the form", async () => {
  function Page({ data, context }: Given) {
    const { def, formData } = useAsFormDef(TwoFieldsForm, { data });
    return (
      <AsForm
        def={def}
        formData={formData}
        formContext={context as { records: Record<string, typeof ann> }}
        types={types}
        renderAfter={(state) => (
          <output>{state.formContext!.records[state.data.first]!.label}</output>
        )}
      />
    );
  }
  const given = (first: string, records: Record<string, unknown>) => (
    <Page data={{ first, second: "" }} context={{ records }} />
  );
  const { container, rerender } = await render(given("a", { a: ann }));
  await rerender(given("b", { b: rex }));
  expect(container.querySelector("output")!.textContent).toBe("Dog");
});

it("a rule of useAsCustomField judges the value it came with", async () => {
  function Rule({ value, limits }: { value: string; limits: Record<string, { max: number }> }) {
    const { error, onBlur } = useAsCustomField<string>({
      path: "first",
      value,
      onChange: () => {},
      rules: [(v) => v.length <= limits[v]!.max || "Too long"],
    });
    useEffect(onBlur, [onBlur]);
    return <output>{error ?? "fine"}</output>;
  }
  const page = (value: string, max: number) => {
    const limits = { [value]: { max } };
    return <Page rule={<Rule value={value} limits={limits} />} />;
  };
  function Page({ rule }: { rule: ReactNode }) {
    const { def, formData } = useAsFormDef(TwoFieldsForm);
    return (
      <AsForm
        def={def}
        formData={formData}
        types={types}
        firstValidation="on-blur"
        renderAfter={() => rule}
      />
    );
  }
  const { container, rerender } = await render(page("a", 1));
  await rerender(page("bb", 1));
  expect(container.querySelector("output")!.textContent).toBe("Too long");
  await rerender(page("ccc", 3));
  expect(container.querySelector("output")!.textContent).toBe("fine");
});

// The error came for the new data: a change of the data hides the errors from before it alone.
it("an error of the server for the data that comes with it shows", async () => {
  function Page({ first, errors }: { first: string; errors?: Record<string, string> }) {
    const { def, formData } = useAsFormDef(TwoFieldsForm, { data: { first, second: "x" } });
    return <AsForm def={def} formData={formData} errors={errors} types={types} />;
  }
  const { container, rerender } = await render(<Page first="a" />);
  const errors = { first: "Taken" };
  await rerender(<Page first="b" errors={errors} />);
  expect(container.textContent).toContain("Taken");
});

it("a function that throws for good is an error of the page, not an old text", async () => {
  const thrown: string[] = [];
  const onError = (event: ErrorEvent) => {
    event.preventDefault();
    thrown.push(event.message);
  };
  window.addEventListener("error", onError);
  const { rerender } = await render(<Beside {...FROM} />);
  await rerender(<Beside {...FROM} context={{ records: {} }} />);
  window.removeEventListener("error", onError);
  expect(thrown.join()).toContain("undefined");
});
