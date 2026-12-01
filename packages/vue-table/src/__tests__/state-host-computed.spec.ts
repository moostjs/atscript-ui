import { describe, it, expect } from "vitest";
import { flushPromises } from "@vue/test-utils";
import { createTableDef, type MetaResponse } from "@atscript/ui";
import { defineAnnotatedType, serializeAnnotatedType } from "@atscript/typescript/utils";
import { mountTableStateDeferred } from "./helpers";

/**
 * A view's host-computed field (`@db.compute.host`) is a read-only column: it
 * rides in `$select` like any visible column, but offers no filter or sort.
 */
function hostComputedMeta(): MetaResponse {
  const string = () => defineAnnotatedType().designType("string").$type;
  const ownerName = defineAnnotatedType()
    .designType("string")
    .optional()
    .annotate("db.compute.host" as never, ["owner"] as never).$type;
  const row = defineAnnotatedType("object")
    .prop("name", string())
    .prop("owner", string())
    .prop("ownerName", ownerName).$type;
  return {
    searchable: false,
    vectorSearchable: false,
    searchIndexes: [],
    primaryKeys: ["name"],
    preferredId: ["name"],
    crud: {},
    actions: [],
    relations: [],
    fields: {
      name: { sortable: true, filterable: true },
      owner: { sortable: true, filterable: true },
      ownerName: { sortable: false, filterable: false, hostComputed: true, readOnly: true },
    },
    type: serializeAnnotatedType(row),
  };
}

describe("buildCurrentQuery — host-computed columns", () => {
  it("$select carries a visible host-computed column, with no filter / sort affordance", async () => {
    const def = createTableDef(hostComputedMeta());
    const host = def.columns.find((c) => c.path === "ownerName")!;
    expect(host).toMatchObject({ sortable: false, filterable: false });

    const { state, pagesFn, init } = mountTableStateDeferred({});
    init(def);
    state.query();
    await flushPromises();

    expect(pagesFn.mock.calls[0][0].controls.$select).toEqual(["name", "owner", "ownerName"]);
    // no filter field is offered for it, and it is not sortable
    expect(state.allColumns.value.find((c) => c.path === "ownerName")).toMatchObject({
      sortable: false,
      filterable: false,
    });
    expect(pagesFn.mock.calls[0][0].controls.$sort).toBeUndefined();

    // hiding it takes it out of $select again (it is an ordinary visible column)
    pagesFn.mockClear();
    state.columnNames.value = ["name", "owner"];
    await flushPromises();
    expect(pagesFn.mock.calls[0][0].controls.$select).toEqual(["name", "owner"]);
  });
});
