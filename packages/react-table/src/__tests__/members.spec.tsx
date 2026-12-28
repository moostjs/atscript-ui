import { expect, it } from "vitest";
import { AsTableRoot, useTable, type AsTableHandle } from "../index";
import { render } from "./helpers";
import { server } from "./server";

// WHY: an app builds on what it finds here, also with a console or in JavaScript.
it("a table shows an app what is meant for it, and nothing of its core", async () => {
  const { url, clientFactory } = server();
  const tables: AsTableHandle[] = [];
  function Page() {
    const table = useTable({ url, clientFactory });
    tables.push(table);
    return <AsTableRoot table={table} />;
  }
  await render(<Page />);
  const table = tables[0]!;
  const state = table.getState();
  const named = {
    handle: Object.keys(table),
    "handle.actions": Object.keys(table.actions),
    "handle.preset": Object.keys(table.preset),
    state: Object.keys(state),
    "state.actions": Object.keys(state.actions),
    "state.preset": Object.keys(state.preset),
  };
  const list = Object.entries(named).map(([of, names]) => [
    of,
    names.toSorted((a, b) => a.localeCompare(b)).join(" "),
  ]);
  expect(Object.fromEntries(list)).toMatchInlineSnapshot(`
    {
      "handle": "actions addFilterField applyUrlQuery buildQuery cellItems cellText clearActive clearSelection closeFilterDialog deselectAll fetchPage getActiveRow getState invalidate loadValueTexts openFilterDialog preset prompt query queryImmediate queryNext removeFieldFilter removeFilterField removeResidualFilter resetColumnWidth resetFilters selectAll selectAllMatching set setActive setColumnWidth setFieldFilter setResidualFilters showConfigDialog toggleAll toggleRow valueText",
      "handle.actions": "countTarget href invoke trigger",
      "handle.preset": "apply batch remove rename resetActive saveActive saveAs setDefault setFavorites toggleFav togglePublic",
      "state": "actions activeIndex allColumns canSelectAllMatching cellItems cellText charts columnNames columns columnWidths configDialogOpen configTab configTabs dimensions filterDialogColumn filterFields filters forceFilters forceSorters grouping ignoreSortersWhenSearched isPkSelected isRowSelectable lastError loadedCount loading loadingMetadata measures metadataError mustRefresh pagination preset queryError querying queryingNext querySelection renderedResults residualFilters results searchTerm selectAllState selectedCount selectedRowObjects selectedRows selection sortableColumns sorters tableDef timeZone topIndex totalCount totalCountKnown valueText",
      "state.actions": "default href invoking row rows table",
      "state.preset": "activeId available availableAspects canSaveActive capabilities defaultId dialogOpen droppedFields favoriteIds isDirty lastError presets systemPresets",
    }
  `);
});
