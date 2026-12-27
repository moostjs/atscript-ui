// Type-level checks, enforced by the typecheck of the package.
import { describe, expectTypeOf, it } from "vitest";
import type { ExportResult, ExportRowsOptions, UseTableExportReturn } from "../index";

type Exported<F> = Extract<ExportResult, { format: F }>;

// WHY: the docs take `rows` out of the result of `format: "rows"`, and the type had none.
async function check({ exportRows }: UseTableExportReturn, options: ExportRowsOptions) {
  expectTypeOf(await exportRows({ format: "rows" })).toEqualTypeOf<Exported<"rows">>();
  expectTypeOf(await exportRows({ format: "xlsx", totals: true })).toEqualTypeOf<
    Exported<"xlsx">
  >();
  expectTypeOf(await exportRows({ format: "csv" })).toEqualTypeOf<Exported<"csv">>();
  // Where the format is not written there it may be any of them.
  expectTypeOf(await exportRows()).toEqualTypeOf<ExportResult>();
  expectTypeOf(await exportRows(options)).toEqualTypeOf<ExportResult>();
}

describe("what an export has", () => {
  it("goes by the `format` in the call", () => void check);
});
