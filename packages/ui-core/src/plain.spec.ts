import { describe, expect, it } from "vitest";
import { computed, nextTick, reactive, shallowReactive, watch } from "vue";
import { plainOf } from "./plain";

describe("plainOf", () => {
  it("copies what changed and what is around it, and keeps the rest", () => {
    const data = reactive({ a: { n: 1 }, rows: [{ n: 1 }, { n: 2 }] });
    const before = plainOf(data);
    expect(before).toEqual({ a: { n: 1 }, rows: [{ n: 1 }, { n: 2 }] });
    expect(plainOf(data)).toBe(before);

    data.rows[1]!.n = 3;
    const after = plainOf(data);
    expect(after).not.toBe(before);
    expect(after.rows[1]).toEqual({ n: 3 });
    expect(after.rows[0]).toBe(before.rows[0]);
    expect(after.a).toBe(before.a);
    expect(before.rows[1]).toEqual({ n: 2 });
  });

  it("follows rows and keys that come and go", () => {
    const data = reactive<{ rows: number[]; extra?: string }>({ rows: [1] });
    data.rows.push(2);
    data.extra = "x";
    expect(plainOf(data)).toEqual({ rows: [1, 2], extra: "x" });
    data.rows.splice(0, 1);
    delete data.extra;
    expect(plainOf(data)).toEqual({ rows: [2] });
  });

  it("tells a watch of a change deep inside", async () => {
    const data = reactive({ a: { b: { c: 1 } } });
    const seen: unknown[] = [];
    const stop = watch(
      computed(() => plainOf(data)),
      (value) => seen.push(value),
    );
    data.a.b.c = 2;
    await nextTick();
    stop();
    expect(seen).toEqual([{ a: { b: { c: 2 } } }]);
  });

  it("hands back everything else as it is", () => {
    const row = { n: 1 };
    const date = new Date();
    expect(plainOf(row)).toBe(row);
    expect(plainOf("x")).toBe("x");
    expect(plainOf(null)).toBe(null);
    expect(plainOf(reactive({ date })).date).toBe(date);
    expect(plainOf(shallowReactive({ row })).row).toBe(row);
  });
});
