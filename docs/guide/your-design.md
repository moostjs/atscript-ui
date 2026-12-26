---
description: Forms and lists in your own design from one annotated type - rows as a table on a wide screen and as cards on a phone, and a form that asks one question at a time, without our components, for Vue and React.
---

<script setup>
import YourDesign from "../.vitepress/theme/YourDesign.vue";
</script>

# Your Design, Our Logic

The two screens on this page look nothing like our components. A bike shop shows its repairs as a table on a wide screen and **as cards on a phone**. Its form asks **one question at a time**, with large buttons:

<YourDesign />

All markup and CSS is written here. The rest comes from one type: the fields and their labels, the rows from the server, sorting, more rows, the checks and the errors.

```atscript
// src/repair.as
@meta.label 'Repair'
@db.table 'repairs'
export interface Repair {
    @meta.id
    @db.default.increment
    @ui.form.hidden
    @ui.table.exclude
    id: number

    @meta.label 'Problem'
    @meta.description 'What is broken?'
    @ui.literalLabel 'tire', 'A flat tire'
    @ui.literalLabel 'brakes', 'The brakes'
    @ui.literalLabel 'other', 'Something else'
    @db.column.dimension
    problem: 'tire' | 'brakes' | 'other'

    @meta.label 'Day'
    @meta.description 'When do you bring it?'
    @meta.required 'Please pick a day'
    @db.column.dimension
    day: string.date

    @meta.label 'Name'
    @meta.description 'What is your name?'
    @meta.required 'We need a name'
    @expect.minLength 2, 'At least two letters'
    name: string
}
```

## A table that becomes cards {#cards}

`<AsTableRoot>` loads the rows and holds the sorting. It draws nothing. The component inside it reads this [state](/tables/state) and writes the markup, once as a `<table>` and once as cards. CSS shows one of them:

::: vue

```vue
<!-- src/RepairsPage.vue -->
<script setup lang="ts">
import { AsTableRoot } from "@atscript/vue-table";
import RepairList from "./RepairList.vue";
</script>

<template>
  <AsTableRoot url="/api/repairs" :limit="20">
    <RepairList />
  </AsTableRoot>
</template>
```

```vue
<!-- src/RepairList.vue -->
<script setup lang="ts">
import { useTableContext } from "@atscript/vue-table";

const { state } = useTableContext();
const { columns, results, sorters, totalCount, queryError, metadataError } = state;

function sortBy(field: string) {
  const [now] = sorters.value;
  const direction = now?.field === field && now.direction === "asc" ? "desc" : "asc";
  sorters.value = [{ field, direction }];
}
</script>

<template>
  <p v-if="metadataError ?? queryError" role="alert">The repairs did not load.</p>
  <table class="wide">
    <thead>
      <tr>
        <th v-for="column in columns" :key="column.path">
          <button type="button" @click="sortBy(column.path)">{{ column.label }} ↕</button>
        </th>
      </tr>
    </thead>
    <tbody>
      <tr v-for="row in results" :key="String(row.id)">
        <td v-for="column in columns" :key="column.path">{{ state.cellText(row, column) }}</td>
      </tr>
    </tbody>
  </table>
  <ul class="cards">
    <li v-for="row in results" :key="String(row.id)">
      <p v-for="column in columns" :key="column.path">
        <small>{{ column.label }}</small> {{ state.cellText(row, column) }}
      </p>
    </li>
  </ul>
  <button v-if="results.length < totalCount" type="button" @click="state.queryNext()">
    More repairs
  </button>
</template>
```

:::

::: react

```tsx
// src/repairs-page.tsx
import { AsTableRoot, useTableContext, useTableState } from "@atscript/react-table";

export const RepairsPage = () => (
  <AsTableRoot url="/api/repairs" limit={20}>
    <RepairList />
  </AsTableRoot>
);

function RepairList() {
  const table = useTableContext();
  const columns = useTableState((state) => state.columns);
  const rows = useTableState((state) => state.results);
  const total = useTableState((state) => state.totalCount);
  const [now] = useTableState((state) => state.sorters);
  const failed = useTableState((state) => state.metadataError ?? state.queryError);

  function sortBy(field: string) {
    const direction = now?.field === field && now.direction === "asc" ? "desc" : "asc";
    table.set({ sorters: [{ field, direction }] });
  }

  return (
    <>
      {failed && <p role="alert">The repairs did not load.</p>}
      <table className="wide">
        <thead>
          <tr>
            {columns.map(({ path, label }) => (
              <th key={path}>
                <button onClick={() => sortBy(path)}>{label} ↕</button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={String(row.id)}>
              {columns.map((column) => (
                <td key={column.path}>{table.cellText(row, column)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <ul className="cards">
        {rows.map((row) => (
          <li key={String(row.id)}>
            {columns.map((column) => (
              <p key={column.path}>
                <small>{column.label}</small> {table.cellText(row, column)}
              </p>
            ))}
          </li>
        ))}
      </ul>
      {rows.length < total && <button onClick={() => void table.queryNext()}>More repairs</button>}
    </>
  );
}
```

:::

```css
/* src/repairs.css */
.wide {
  width: 100%;
}
.wide :is(th, td) {
  padding: 0.75em;
  border-bottom: 3px solid;
  text-align: start;
}
.cards {
  display: none;
  padding: 0;
  list-style: none;
}
.cards li {
  margin-block: 1em;
  padding: 1em 1.5em;
  border-radius: 1.5em;
  background: #ffe45c;
  color: #1a1a1a;
}
.cards p:first-child {
  font-size: 1.5em;
}
@media (max-width: 40em) {
  .wide {
    display: none;
  }
  .cards {
    display: block;
  }
}
```

A click on a head writes the new sorting into the state, and the table loads the rows. Filters, a search and saved views work in the same way: see [Your Own Table UI](/tables/own-ui).

## One question at a time {#questions}

The form shows one field, and "Next" asks for the following one. Two small components draw the fields, one for texts and dates, one for choices. Each gets [all that the form knows](/forms/custom-components#the-props) about its field: the label, the options, the error.

::: vue

```vue
<!-- src/BigInput.vue -->
<script setup lang="ts">
import type { TAsComponentProps } from "@atscript/vue-form";

defineProps<TAsComponentProps<string | null | undefined>>();
</script>

<template>
  <div class="question">
    <label :for="inputId">{{ description }}</label>
    <input
      :id="inputId"
      v-model="model.value"
      :type="type"
      :aria-invalid="!!error || undefined"
      :aria-describedby="error ? errorId : undefined"
      @blur="onBlur"
    />
    <p v-if="error" :id="errorId" role="alert">{{ error }}</p>
    <button type="submit">Next</button>
  </div>
</template>
```

```vue
<!-- src/BigChoice.vue -->
<script setup lang="ts">
import type { TAsComponentProps } from "@atscript/vue-form";
import { optKey, optLabel } from "@atscript/ui";

defineProps<TAsComponentProps<string | null | undefined>>();
</script>

<template>
  <div class="question" role="group" :aria-label="description">
    <p>{{ description }}</p>
    <!-- Each button writes its value, and submits: the next question follows. -->
    <button
      v-for="option in options"
      :key="optKey(option)"
      type="submit"
      @click="model.value = optKey(option)"
    >
      {{ optLabel(option) }}
    </button>
    <p v-if="error" role="alert">{{ error }}</p>
  </div>
</template>
```

```vue
<!-- src/RepairForm.vue -->
<script setup lang="ts">
import { AsField, createAsFormDef, focusFirstField, useAsForm } from "@atscript/vue-form";
import { fieldOf } from "@atscript/ui";
import { nextTick, ref, useTemplateRef } from "vue";
import BigChoice from "./BigChoice.vue";
import BigInput from "./BigInput.vue";
import { Repair } from "./repair.as";

const emit = defineEmits<{ save: [repair: Repair] }>();
const { def, formData } = createAsFormDef(Repair);
const types = { text: BigInput, date: BigInput, select: BigChoice };
const form = useAsForm({ def: () => def, formData: () => formData, types: () => types });

const questions = ["problem", "day", "name"] as const;
const step = ref(0);
const root = useTemplateRef<HTMLFormElement>("root");

async function next(event: Event) {
  const checked = form.onSubmit(event);
  const errors = checked.ok ? [] : checked.errors;
  if (errors.some(({ path }) => path === questions[step.value])) return;
  if (step.value < questions.length - 1) await show(step.value + 1);
  else if (checked.ok) emit("save", checked.data);
}

async function show(to: number) {
  step.value = to;
  await nextTick();
  focusFirstField(root.value);
}
</script>

<template>
  <form ref="root" novalidate @submit.prevent="next">
    <progress :value="step + 1" :max="questions.length" aria-label="Questions" />
    <AsField :key="questions[step]" :field="fieldOf(def, questions[step]!)" />
    <button v-if="step > 0" type="button" @click="show(step - 1)">Back</button>
  </form>
</template>
```

:::

::: react

```tsx
// src/big-fields.tsx
import { optKey, optLabel, useAsTextInput, type AsComponentProps } from "@atscript/react-form";

export function BigInput(props: AsComponentProps<string | null>) {
  const { value, onChange, inputId, error, errorId } = props;
  const { inputProps } = useAsTextInput(value, onChange, props);
  return (
    <div className="question">
      <label htmlFor={inputId}>{props.description}</label>
      <input
        {...inputProps}
        id={inputId}
        type={props.type}
        aria-invalid={!!error || undefined}
        aria-describedby={error ? errorId : undefined}
        onBlur={props.onBlur}
      />
      {error && (
        <p id={errorId} role="alert">
          {error}
        </p>
      )}
      <button type="submit">Next</button>
    </div>
  );
}

/** Each button writes its value, and submits: the next question follows. */
export function BigChoice({ description, options, onChange, error }: AsComponentProps<string>) {
  return (
    <div className="question" role="group" aria-label={description}>
      <p>{description}</p>
      {options?.map((option) => (
        <button key={optKey(option)} type="submit" onClick={() => onChange(optKey(option))}>
          {optLabel(option)}
        </button>
      ))}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
```

```tsx
// src/repair-form.tsx
import {
  AsField,
  AsFormRoot,
  fieldOf,
  focusFirstField,
  useAsForm,
  useAsFormDef,
} from "@atscript/react-form";
import { useRef, useState, type FormEvent } from "react";
import { flushSync } from "react-dom";
import { BigChoice, BigInput } from "./big-fields";
import { Repair } from "./repair.as";

const types = { text: BigInput, date: BigInput, select: BigChoice };
const questions = ["problem", "day", "name"] as const;

export function RepairForm({ save }: { save: (repair: Repair) => void }) {
  const { def, formData } = useAsFormDef(Repair);
  const form = useAsForm({ def, formData });
  const [step, setStep] = useState(0);
  const root = useRef<HTMLFormElement>(null);
  const question = questions[step]!;

  function next(event: FormEvent) {
    event.preventDefault();
    const checked = form.submit();
    const errors = checked.ok ? [] : checked.errors;
    if (errors.some(({ path }) => path === question)) return;
    if (step < questions.length - 1) show(step + 1);
    else if (checked.ok) save(checked.data);
  }

  function show(to: number) {
    flushSync(() => setStep(to));
    focusFirstField(root.current);
  }

  return (
    <AsFormRoot form={form} types={types}>
      <form {...form.formProps} ref={root} onSubmit={next}>
        <progress value={step + 1} max={questions.length} aria-label="Questions" />
        <AsField key={question} field={fieldOf(def, question)} />
        {step > 0 && (
          <button type="button" onClick={() => show(step - 1)}>
            Back
          </button>
        )}
      </form>
    </AsFormRoot>
  );
}
```

:::

```css
/* src/repair-form.css */
.question {
  display: grid;
  gap: 1rem;
  font-size: 2rem;
}
.question :is(input, button) {
  padding: 1rem 1.5rem;
  border: 3px solid;
  border-radius: 999px;
  font: inherit;
}
.question button {
  background: #ffe45c;
  color: #1a1a1a;
}
```

- **The rules are those of the type.** `errors` has the answers that are still wrong. The form stays at a question until its own answer is right.
- **`<AsField>` draws nothing itself.** It takes your component from `types`, by the kind of the field, and gives it the props. A component can also ask for them itself, with `useAsField()`: [Composables Only](/forms/own-ui-vue) with Vue, [Hooks Only](/forms/own-ui-react) with React.
- **`focusFirstField()`** puts the cursor into the next question.
- To send the answers to the server and show its errors, see [An Edit Page from Start to End](/forms/canonical-example).

If the server has to choose the next question, take a [workflow](/workflows/).

## Next steps

- [How much of the look do you want to own?](./what#your-look): from a color to all of the markup
- [Your Own Table UI](/tables/own-ui): filters, pages and selection in a list of yours
- [A Form in Your Own Layout](/forms/own-ui): all fields at once, each where you put it
