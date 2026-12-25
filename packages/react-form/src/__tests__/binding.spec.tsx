import { Activity, StrictMode, useLayoutEffect, useState } from "react";
import { reactive, ref, type Unit } from "@atscript/ui-core/reactivity";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Start } from "../internal";
import { useLive, useTracked, useUnit } from "../reactivity";
import { input, render, settle } from "./helpers";

describe("useTracked", () => {
  it("renders again for a change of what it reads, and for nothing else", async () => {
    const state = reactive({ shown: "a", other: 1 });
    const renders = vi.fn();
    function Shown() {
      const shown = useTracked(() => state.shown);
      renders();
      return shown;
    }
    const { container } = await render(<Shown />);
    state.other++;
    await settle();
    expect(renders).toHaveBeenCalledTimes(1);
    state.shown = "b";
    await settle();
    expect(container.textContent).toBe("b");
    expect(renders).toHaveBeenCalledTimes(2);
  });

  it("follows another source from the render that brings it", async () => {
    const one = ref("one");
    const two = ref("two");
    const Shown = ({ source }: { source: typeof one }) => useTracked(source);
    const { container, rerender } = await render(<Shown source={one} />);
    await rerender(<Shown source={two} />);
    expect(container.textContent).toBe("two");
    two.value = "more";
    await settle();
    expect(container.textContent).toBe("more");
  });

  describe("the warning of a component that renders again and again", () => {
    afterEach(() => void vi.restoreAllMocks());

    it("comes when its own renders change what it reads", async () => {
      const logged = vi.spyOn(console, "error").mockImplementation(() => {});
      const count = ref(0);
      function Shown() {
        const shown = useTracked(count);
        useLayoutEffect(() => {
          if (shown < 45) count.value++;
        });
        return shown;
      }
      await render(<Shown />);
      expect(logged).toHaveBeenCalledOnce();
      expect(logged.mock.calls[0]![0]).toContain("renders again and again");
    });

    // WHY: a key that is held down, or typed by a test, leaves no pause for a timer.
    it("does not come with 400 keys without a pause", async () => {
      const logged = vi.spyOn(console, "error").mockImplementation(() => {});
      const count = ref(0);
      function Shown() {
        const shown = useTracked(count);
        return <button onKeyDown={() => void count.value++}>{shown}</button>;
      }
      const { container } = await render(<Shown />);
      const button = container.querySelector("button")!;
      for (let i = 0; i < 400; i++) {
        button.dispatchEvent(new KeyboardEvent("keydown", { key: "a", bubbles: true }));
        await Promise.resolve();
      }
      expect(container.textContent).toBe("400");
      expect(logged).not.toHaveBeenCalled();
    });
  });

  it("has the new value rendered within the event that wrote it, so the caret stays", async () => {
    const text = ref("ab");
    function Input() {
      return (
        <input value={useTracked(text)} onChange={(e) => (text.value = e.currentTarget.value)} />
      );
    }
    const { container } = await render(<Input />);
    const element = container.querySelector("input")!;
    // What moves the caret in a browser: any write of the value by React.
    const writes: string[] = [];
    const tracked = Object.getOwnPropertyDescriptor(element, "value")!;
    Object.defineProperty(element, "value", {
      ...tracked,
      set(next: string) {
        writes.push(next);
        tracked.set!.call(this, next);
      },
    });
    input(element, "aXb");
    expect(element.value).toBe("aXb");
    await settle();
    expect(element.value).toBe("aXb");
    expect(writes).toEqual([]);
  });
});

describe("useUnit", () => {
  function counted() {
    const log: string[] = [];
    let made = 0;
    const create = (): { id: number } & Unit => {
      const id = ++made;
      return {
        id,
        start: () => {
          log.push(`start ${id}`);
          return () => void log.push(`stop ${id}`);
        },
      };
    };
    return { log, create };
  }

  it("runs one unit in StrictMode, and leaves none after an unmount", async () => {
    const { log, create } = counted();
    let shown = 0;
    function Holder() {
      shown = useUnit(create).id;
      return null;
    }
    const { unmount } = await render(
      <StrictMode>
        <Holder />
      </StrictMode>,
    );
    expect(log).toEqual([`start ${shown}`, `stop ${shown}`, `start ${shown}`]);
    unmount();
    expect(log.at(-1)).toBe(`stop ${shown}`);
  });

  it("stops in a hidden Activity and goes on with the same unit", async () => {
    const { log, create } = counted();
    const Holder = () => useUnit(create).id;
    const page = (mode: "visible" | "hidden") => (
      <Activity mode={mode}>
        <Holder />
      </Activity>
    );
    const { rerender } = await render(page("visible"));
    await rerender(page("hidden"));
    await rerender(page("visible"));
    expect(log).toEqual(["start 1", "stop 1", "start 1"]);
  });

  it("makes another unit for another dependency", async () => {
    const { log, create } = counted();
    const Holder = ({ of }: { of: string }) => useUnit(create, undefined, [of]).id;
    const { container, rerender } = await render(<Holder of="a" />);
    await rerender(<Holder of="a" />);
    await rerender(<Holder of="b" />);
    expect(container.textContent).toBe("2");
    expect(log).toEqual(["start 1", "stop 1", "start 2"]);
  });
});

describe("the props of useUnit", () => {
  // WHY: the new unit read those of the render before it, and kept what it made of them.
  it("are the current ones for a unit made again, and follow the last render", async () => {
    const seen: string[] = [];
    let now!: () => string;
    function Holder({ of, text }: { of: string; text: string }) {
      useUnit(
        (live: { text: string }) => {
          seen.push(live.text);
          now = () => live.text;
          return { start: () => () => {} };
        },
        { text },
        [of],
      );
      return null;
    }
    const { rerender } = await render(<Holder of="a" text="one" />);
    await rerender(<Holder of="a" text="two" />);
    expect([seen, now()]).toEqual([["one"], "two"]);
    await rerender(<Holder of="b" text="three" />);
    expect([seen, now()]).toEqual([["one", "three"], "three"]);
  });
});

describe("Start", () => {
  it("starts its unit before those of what follows it, and useUnit would not", async () => {
    const log: string[] = [];
    const unit = (name: string) => ({
      start: () => {
        log.push(name);
        return () => {};
      },
    });
    function Field({ name }: { name: string }) {
      useUnit(() => unit(name));
      return null;
    }
    function Form() {
      const [form] = useState(() => unit("form"));
      return (
        <>
          <Start unit={form} />
          <Field name="field" />
        </>
      );
    }
    await render(<Form />);
    expect(log).toEqual(["form", "field"]);
  });
});

describe("useLive", () => {
  it("has the props of the last render, also one that is gone", async () => {
    let live!: { a?: number; b?: number };
    const Holder = (props: { a?: number; b?: number }) => {
      live = useLive(props);
      return null;
    };
    const { rerender } = await render(<Holder a={1} b={2} />);
    const first = live;
    await rerender(<Holder a={3} />);
    expect(live).toBe(first);
    expect({ ...live }).toEqual({ a: 3 });
  });
});
