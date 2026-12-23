import { Component, StrictMode, useEffect, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, settle } from "./helpers";

// A component that passes new functions, objects, arrays and rows at every render, and reads what
// comes of them, may render once more for its own render, and has to end there.

/** How often a component rendered. It throws where a page would hang. */
export function createCounter(limit = 40) {
  let renders = 0;
  return {
    one() {
      if (++renders > limit) throw new Error("It renders again and again.");
    },
    take() {
      const taken = renders;
      renders = 0;
      return taken;
    },
  };
}
export type Counter = ReturnType<typeof createCounter>;

class Boundary extends Component<{ children: ReactNode }> {
  override state = { failure: undefined as Error | undefined };
  static getDerivedStateFromError = (failure: Error) => ({ failure });
  override render() {
    const { failure } = this.state;
    return failure ? <pre data-failure="">{String(failure)}</pre> : this.props.children;
  }
}

/** Renders the page, then twice more, and gives the number of renders each time. */
export async function countRenders(
  makePage: (counter: Counter) => (props: { round: number }) => ReactNode,
  strict: boolean,
) {
  const counter = createCounter();
  const Page = makePage(counter);
  let next!: (round: number) => void;
  function Rounds() {
    const [round, setRound] = useState(0);
    useEffect(() => {
      next = setRound;
    }, []);
    return <Page round={round} />;
  }
  const page = (
    <Boundary>
      <Rounds />
    </Boundary>
  );
  const { container } = await render(strict ? <StrictMode>{page}</StrictMode> : page);
  await settle();
  const failure = () => container.querySelector("[data-failure]")?.textContent;
  const counts = [counter.take()];
  for (let round = 1; round < 3 && !failure(); round++) {
    flushSync(() => next(round));
    await settle();
    counts.push(counter.take());
  }
  return { counts, failure: failure(), container };
}

/** A spec for each hook of `cases`, and one that says so when a public hook has none. */
export function sweep(
  exports: object,
  cases: Record<string, (counter: Counter) => (props: { round: number }) => ReactNode>,
  { mount, again }: { mount: number; again: number },
) {
  beforeEach(() => void vi.spyOn(console, "error").mockImplementation(() => {}));
  afterEach(() => void vi.restoreAllMocks());

  it("has a case for every public hook", () => {
    const names = Object.keys(exports).filter((name) => /^use[A-Z]/.test(name));
    const covered = new Set(Object.keys(cases).map((name) => name.split(":")[0]!));
    expect(names.filter((name) => !covered.has(name))).toEqual([]);
  });

  describe.each([
    ["", false],
    [" in StrictMode", true],
  ] as const)("renders only a few times%s", (_, strict) => {
    it.each(Object.keys(cases))("%s", async (name) => {
      const { counts, failure } = await countRenders(cases[name]!, strict);
      // `COUNTS=1` lists them.
      if (process.env.COUNTS) {
        process.stdout.write(`${name}${strict ? " (strict)" : ""}: ${failure ?? counts.join(" ")}
`);
      }
      expect(failure).toBeUndefined();
      const times = strict ? 2 : 1;
      expect(counts[0]).toBeLessThanOrEqual(mount * times);
      for (const count of counts.slice(1)) expect(count).toBeLessThanOrEqual(again * times);
    });
  });
}
