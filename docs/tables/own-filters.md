---
description: Show fewer inputs in the filter bar of a table, put your own date picker into the filters, ask what a column can be filtered by, and write a filter dialog of your own.
---

# Filter Controls of Your Own

Our filter bar and filter dialog work for every column. This page is for the parts that should look or work differently. Some examples take a type or a function from `@atscript/ui-table`: install it for them.

| You want                                       | Take                                                                                                                                                                                    |
| ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| one select or checkbox for one column          | the state of the table: [A filter of your own](./own-ui#filters-of-your-own)                                                                                                            |
| a bar with three inputs and a "More" button    | [`maxVisible`](#overflow), on this page                                                                                                                                                 |
| the whole bar as one line on a phone           | [`fold`](/tables/filtering#fold), or [a line of your own](#fold)                                                                                                                        |
| your date picker inside our dialog             | the control [`filterInput`](#filter-input), on this page                                                                                                                                |
| your own dialog for all columns                | the control [`filterDialog`](#a-dialog), on this page                                                                                                                                   |
| the list of customers or cities in your design | [`useValueHelpTable`](/api/vue-table-state#usevaluehelptable) and [`useDistinctPicker`](/api/vue-table-state#usedistinctpicker) in Vue, [`useAsFilterField`](/api/react-table) in React |

## Fewer inputs in the bar {#overflow}

With `maxVisible` only the first inputs stand in the bar. The others are behind a button that opens them in a popover. It shows how many of the hidden ones are filtering, so that nobody wonders where the rows are:

::: vue

```vue
<AsFilters :max-visible="3" />
```

:::

::: react

```tsx fragment
<AsFilters maxVisible={3} />
```

:::

The number is fixed. The bar does not measure its place: on a small screen, give it a smaller number. With `overflow` set to `"none"` there is no button, and the others are not shown at all. They filter all the same, so show them somewhere else.

### The button and the popover {#controlling-the-popover}

::: vue

```vue
<!-- src/FilterBar.vue -->
<script setup lang="ts">
import { ref } from "vue";
import { AsFilters } from "@atscript/vue-table";

const open = ref(false);
</script>

<template>
  <AsFilters v-model:overflow-open="open" :max-visible="3">
    <template #overflow-trigger="{ activeCount }">
      <button type="button">More ({{ activeCount }})</button>
    </template>
  </AsFilters>
</template>
```

The slot `#overflow-trigger` has to be **one** element that can take the focus. `#overflow` replaces what is in the popover, and gets `columns` and `close`. Two events, `@overflow-open-auto-focus` and `@overflow-close-auto-focus`, let you put the focus somewhere else, after `event.preventDefault()`.

:::

::: react

```tsx
// src/filter-bar.tsx
import { useState } from "react";
import { AsFilters } from "@atscript/react-table";

export function FilterBar() {
  const [open, setOpen] = useState(false);
  return (
    <AsFilters
      maxVisible={3}
      overflowOpen={open}
      onOverflowOpenChange={setOpen}
      renderOverflowTrigger={({ activeCount }) => (
        <button type="button">More ({activeCount})</button>
      )}
    />
  );
}
```

`renderOverflowTrigger` returns **one** element that can take the focus and passes its props and its `ref` on. `renderOverflow` replaces what is in the popover, and gets `columns` and `close`. `onOverflowOpenAutoFocus` and `onOverflowCloseAutoFocus` let you put the focus somewhere else, after `event.preventDefault()`.

:::

## What is on, in words {#fold}

`useFilterSummary()` says what filters the table: the words of the line that [`fold`](/tables/filtering#fold) shows. Each filter has a `clear()`, so chips above a table are a few lines:

::: vue

```vue
<!-- src/ActiveFilters.vue, inside <AsTableRoot> -->
<script setup lang="ts">
import { useFilterSummary } from "@atscript/vue-table";

const { items, text } = useFilterSummary();
</script>

<template>
  <p>
    {{ text }}
    <button v-for="(item, i) in items" :key="item.path ?? i" type="button" @click="item.clear">
      {{ item.label }} {{ item.text }} ×
    </button>
  </p>
</template>
```

:::

::: react

```tsx
// src/active-filters.tsx, inside <AsTableRoot>
import { useFilterSummary } from "@atscript/react-table";

export function ActiveFilters() {
  const { items, text } = useFilterSummary();
  return (
    <p>
      {text}
      {items.map((item, i) => (
        <button key={item.path ?? i} type="button" onClick={item.clear}>
          {item.label} {item.text} ×
        </button>
      ))}
    </p>
  );
}
```

:::

To change only what stands in our button, take the slot `#fold-trigger`, in React `renderFoldTrigger`. It gets `text`, `count` and `items`, and whether the bar is folded.

## Your input for a value {#filter-input}

`filterInput` in [`controls`](./customization#controls-map-controls) is the input for the value of one condition in the dialog. Take over the dates, and leave the rest to ours:

::: vue

```vue
<!-- src/FilterInput.vue -->
<script setup lang="ts">
import type { ColumnDef } from "@atscript/ui";
import type { ColumnFilterType, FilterCondition } from "@atscript/ui-table";
import { AsFilterInput } from "@atscript/vue-table";

const props = defineProps<{
  column: ColumnDef;
  condition: FilterCondition;
  filterType: ColumnFilterType;
}>();
const emit = defineEmits<{ "update:condition": [condition: FilterCondition] }>();

function setDay(event: Event) {
  const day = (event.target as HTMLInputElement).value; // "2026-10-05"
  emit("update:condition", { ...props.condition, value: [day] });
}
</script>

<template>
  <!-- your date picker, for a condition with one day -->
  <input
    v-if="filterType === 'date' && !['bw', 'null', 'notNull'].includes(condition.type)"
    type="date"
    :aria-label="column.label"
    :value="condition.value[0]"
    @change="setDay"
  />
  <AsFilterInput v-else v-bind="props" @update:condition="emit('update:condition', $event)" />
</template>
```

:::

::: react

```tsx
// src/filter-input.tsx
import { AsFilterInput, type AsFilterInputProps } from "@atscript/react-table";

export function FilterInput(props: AsFilterInputProps) {
  const { column, condition, filterType, onChange } = props;
  // your date picker, for a condition with one day
  if (filterType === "date" && !["bw", "null", "notNull"].includes(condition.type)) {
    return (
      <input
        type="date"
        aria-label={column.label}
        value={String(condition.value[0] ?? "")}
        onChange={(event) => onChange({ ...condition, value: [event.target.value] })} // "2026-10-05"
      />
    );
  }
  return <AsFilterInput {...props} />;
}
```

:::

`filterType` is `"text"`, `"number"`, `"boolean"`, `"enum"`, `"ref"`, `"date"` or `"datetime"`. A date can also be a word such as `today-6`, from one of the buttons or from a link: show it, or leave such a value to our input.

In the same way, `filterField` replaces a whole field of the bar, and `filterValueHelp` the list of values in the dialog.

## Your input that takes a pasted list {#pasted-list}

`useAsFilterField(column)` is what our inputs in the bar are made of. With it, an input of yours takes [many values at once](./filtering#paste-many-values), and needs one line for it in its paste event:

::: vue

```vue
<!-- src/NumbersFilter.vue -->
<script setup lang="ts">
import type { ColumnDef } from "@atscript/ui";
import { useAsFilterField } from "@atscript/vue-table";

const props = defineProps<{ column: ColumnDef }>();
const { search, setSearch, commitTyped, paste, pasteResult, undoPaste } = useAsFilterField(
  () => props.column,
);

function onPaste(event: ClipboardEvent) {
  if (paste(event.clipboardData?.getData("text") ?? "")) event.preventDefault(); // [!code highlight]
}
</script>

<template>
  <input
    :aria-label="column.label"
    :value="search"
    @input="setSearch(($event.target as HTMLInputElement).value)"
    @keydown.enter.prevent="commitTyped()"
    @paste="onPaste"
  />
  <span role="status">{{ pasteResult?.message }}</span>
  <button v-if="pasteResult?.canUndo" type="button" @click="undoPaste">Undo</button>
</template>
```

:::

::: react

```tsx
// src/numbers-filter.tsx
import { useAsFilterField, type ColumnDef } from "@atscript/react-table";

export function NumbersFilter({ column }: { column: ColumnDef }) {
  const { search, setSearch, commitTyped, paste, pasteResult, undoPaste } =
    useAsFilterField(column);
  return (
    <>
      <input
        aria-label={column.label}
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") commitTyped();
        }}
        onPaste={(event) => {
          if (paste(event.clipboardData.getData("text"))) event.preventDefault(); // [!code highlight]
        }}
      />
      <span role="status">{pasteResult?.message}</span>
      {pasteResult?.canUndo && (
        <button type="button" onClick={() => undoPaste()}>
          Undo
        </button>
      )}
    </>
  );
}
```

:::

- `paste` gives `false` for a text that is one value, "New York". The browser then pastes it as ever.
- Read the event, as here, and not the text of the input afterwards: a browser drops the line breaks of a column of cells, and makes `123` of `1 2 3` in an input with `type="number"`.
- What fits no value is in the input afterwards, and in `pasteResult.rest`. Enter reads it again.
- `pasteResult.canUseAsOne` offers `pasteAsOne()`: the filter then looks for the text as it was, `a; b`.
- `onPasteKey(event)` in the event for a key undoes the paste with Ctrl+Z or Cmd+Z.
- `linkNote` says that the filter is [too long for the address](./url-state#too-long).

In a dialog of yours, `filter.paste(index, text)` does the same for the condition at `index`, and `filter.pasteNote` is the message. To only take a text apart, there is [`splitFilterValues()`](/api/ui-table#splitfiltervalues).

## A dialog {#a-dialog}

`useTableFilter` holds a **copy** of the filter of one column. The user edits the copy, and only `apply()` writes it into the table. The example uses `Modal` from [Dialogs of Your Own](./own-dialogs):

::: vue

```vue
<!-- src/FilterDialog.vue -->
<script setup lang="ts">
import { computed } from "vue";
import { conditionLabel, type FilterConditionType } from "@atscript/ui-table";
import { AsFilterInput, useTableContext, useTableFilter } from "@atscript/vue-table";
import Modal from "./Modal.vue";

const { state } = useTableContext();
const column = computed(() => state.filterDialogColumn.value);
const filter = useTableFilter(column, state);
const { conditions, availableConditions, filterType, hint, shortcuts } = filter;

function save() {
  filter.apply();
  state.closeFilterDialog();
}
function setType(index: number, event: Event) {
  const type = (event.target as HTMLSelectElement).value as FilterConditionType;
  filter.updateCondition(index, { type, value: [] });
}
</script>

<template>
  <Modal v-if="column" :key="column.path" :label="column.label" @cancel="state.closeFilterDialog()">
    <p v-if="hint">{{ hint }}</p>
    <div v-for="(condition, index) in conditions" :key="index">
      <select aria-label="Condition" :value="condition.type" @change="setType(index, $event)">
        <option v-for="type in availableConditions" :key="type" :value="type">
          {{ conditionLabel(type, filterType) }}
        </option>
      </select>
      <AsFilterInput
        :column="filter.column.value ?? column"
        :condition="condition"
        :filter-type="filterType!"
        @update:condition="filter.updateCondition(index, $event)"
      />
      <button type="button" @click="filter.removeCondition(index)">Remove</button>
    </div>
    <button v-for="s in shortcuts" :key="s.id" type="button" @click="filter.applyShortcut(s)">
      {{ s.label }}
    </button>
    <button type="button" @click="filter.addCondition()">One more</button>
    <button type="button" @click="state.closeFilterDialog()">Cancel</button>
    <button type="button" @click="save">Apply</button>
  </Modal>
</template>
```

:::

::: react

```tsx
// src/filter-dialog.tsx
import { conditionLabel, type FilterConditionType } from "@atscript/ui-table";
import {
  AsFilterInput,
  useTableContext,
  useTableFilter,
  useTableState,
  type ColumnDef,
} from "@atscript/react-table";
import { Modal } from "./Modal";

export function FilterDialog() {
  const column = useTableState((state) => state.filterDialogColumn);
  return column && <EditFilter key={column.path} column={column} />;
}

function EditFilter({ column }: { column: ColumnDef }) {
  const { closeFilterDialog } = useTableContext();
  const filter = useTableFilter(column);
  const { filterType = "text" } = filter;
  const save = () => {
    filter.apply();
    closeFilterDialog();
  };
  const setType = (index: number, type: string) =>
    filter.updateCondition(index, { type: type as FilterConditionType, value: [] });

  return (
    <Modal label={column.label} onCancel={closeFilterDialog}>
      {filter.hint && <p>{filter.hint}</p>}
      {filter.conditions.map((condition, index) => (
        <div key={index}>
          <select
            aria-label="Condition"
            value={condition.type}
            onChange={(event) => setType(index, event.target.value)}
          >
            {filter.availableConditions.map((type) => (
              <option key={type} value={type}>
                {conditionLabel(type, filterType)}
              </option>
            ))}
          </select>
          <AsFilterInput
            column={filter.column ?? column}
            condition={condition}
            filterType={filterType}
            onChange={(next) => filter.updateCondition(index, next)}
          />
          <button onClick={() => filter.removeCondition(index)}>Remove</button>
        </div>
      ))}
      {filter.shortcuts.map((shortcut) => (
        <button key={shortcut.id} onClick={() => filter.applyShortcut(shortcut)}>
          {shortcut.label}
        </button>
      ))}
      <button onClick={() => filter.addCondition()}>One more</button>
      <button onClick={closeFilterDialog}>Cancel</button>
      <button onClick={save}>Apply</button>
    </Modal>
  );
}
```

:::

Give it to the table as `filterDialog` in `controls`. It opens from the menu of a column and from the button in a filter field.

- For a column with a [list of values](./filter-pickers), the picked ones are in `picked`, apart from `conditions`. Show both, or the user cannot see all that is set. `apply()` keeps what you do not show.
- `shortcuts` are the buttons of the [date filters](./date-filters), and empty for other columns.
- **`hint` and `filter.column` are for [amounts in cents](./filtering#amounts-in-cents).** The hint says "Filter by one currency first" while the column takes no amount. `filter.column` knows the digits of the currency, so that `AsFilterInput` takes `19.99`.
- `useConditionFormat()` puts a condition into words, as on our chips.

## What a column can be filtered by {#storage-kind-valuekind}

These functions of `@atscript/ui-table` tell what our components offer for a column of `allColumns`:

| Function                               | Gives                                                                                                                |
| -------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `isColumnFilterable(column)`           | whether it takes any filter. Ask this and not `column.filterable`, which is `false` for a list that takes "is empty" |
| `columnFilterConditions(column)`       | the conditions: `["eq", "ne", "gt", …]`                                                                              |
| `columnFilterKind(column)`             | which input fits: `"date"`, `"number"`, …                                                                            |
| `columnDefaultCondition(column)`       | the condition to start with                                                                                          |
| `parseColumnFilterInput(text, column)` | the condition for [a typed text](./filtering#what-a-user-can-type), or `undefined` if it is none                     |

For an amount in cents, do not pass the `column` itself, but the one that knows the digits of the currency: `state.valuePickers.filterColumn(column)` in Vue, `useTableFilter(column).column` in React. `parseColumnFilterInput("19.99", …)` then gives `{ type: "eq", value: [1999] }`.

You need not turn values into the right form: write a text, and the table sends a number for a number column. Only a condition that the column offers is safe. Others are refused by the server.

## Next steps

- [Dialogs of Your Own](./own-dialogs): the settings and the others
- [Your Own Table UI](./own-ui): without our components
- [Filters](./filtering): how conditions combine
