---
outline: deep
---

# Collapsible Sections

Use `<AsCollapsible>` directly to give your own custom component the same
section chrome `AsObject` renders nested objects with — plus header-row
actions `AsObject` can't expose. A custom `@ui.form.component` only renders
_inside_ a section body, so it can never reach the header. Tag
`AsCollapsible` yourself and you own the title row: badges, sub-text, and
action buttons aligned with the heading.

## The smallest example

A custom "Active sessions" component that owns its own section header and
hangs a "Log out all others" button off the title row. It receives the
standard props of a field component, so
`path` and `level` come from the resolved field.

::: vue

```vue
<!-- SessionsSection.vue -->
<script setup lang="ts">
import { AsCollapsible, type TAsComponentProps } from "@atscript/vue-form";

const props = defineProps<TAsComponentProps<unknown[]>>();

function logoutOthers(): void {
  /* call your API */
}
</script>

<template>
  <AsCollapsible
    :level="props.level ?? 1"
    :path="props.path"
    :class="props.class"
    title="Active sessions"
    description="Devices currently signed in to your account"
  >
    <template #actions>
      <button type="button" @click="logoutOthers">Log out all others</button>
    </template>
    <template #body>
      <ul>
        <li v-for="s of props.model.value" :key="(s as any).id">
          {{ (s as any).device }}
        </li>
      </ul>
    </template>
  </AsCollapsible>
</template>
```

:::

::: react

```tsx
import { AsCollapsible, type TAsComponentProps } from "@atscript/react-form";

interface Session {
  id: string;
  device: string;
}

export function SessionsSection({ value, level, path, className }: TAsComponentProps<Session[]>) {
  const logoutOthers = () => {
    /* call your API */
  };
  return (
    <AsCollapsible
      level={level ?? 1}
      path={path}
      className={className}
      title="Active sessions"
      description="Devices currently signed in to your account"
      actions={
        <button type="button" onClick={logoutOthers}>
          Log out all others
        </button>
      }
    >
      <ul>
        {value?.map((session) => (
          <li key={session.id}>{session.device}</li>
        ))}
      </ul>
    </AsCollapsible>
  );
}
```

:::

Register it in the components map and tag the field:

```atscript
@meta.label 'Active sessions'
@ui.form.component 'sessions-section'
sessions: {
    id: string
    device: string
}[]
```

::: vue

```vue
<AsForm
  :def="def"
  :form-data="formData"
  :types="types"
  :components="{ 'sessions-section': SessionsSection }"
/>
```

:::

::: react

```tsx fragment
const components = { "sessions-section": SessionsSection }; // outside of the page's component

<AsForm def={def} formData={formData} types={types} components={components} />;
```

:::

The section renders with the standard chrome — clickable summary, chevron,
expand/collapse — and the "Log out all others" button sits on the title row.

## When to reach for it vs `AsObject`

- **`AsObject`** — the default. It already wraps every nested object in
  `AsCollapsible` and recurses into the children automatically. If you only
  need stock section chrome around a nested object, do nothing; you get it
  for free. See [Nested Objects](/forms/nested-objects).
- **`AsCollapsible`** — reach for it when you need that chrome around a
  _custom_ component, or when you need **header-row actions** (sessions,
  roles, devices, API keys…) that `AsObject` doesn't expose.

## Props

The fields you'll set most:

| Prop              | Meaning                                                                                                                   |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `level`           | **Required.** How deep it is, which decides the look (see table below).                                                   |
| `path`            | Unique key registered with the sections store for expand/collapse + error-driven auto-open. Must be unique (see gotchas). |
| `title`           | Header heading text.                                                                                                      |
| `description`     | Sub-text under the title.                                                                                                 |
| `error`           | Renders an alert row at the top of the body — or with the empty state, while the value is unset.                          |
| `errorId`         | Id of that alert in the empty state (pass `props.errorId`); the built-in "Add …" button refers to it.                     |
| `defaultOpen`     | Open on first mount. Defaults to `false`.                                                                                 |
| `hidden`          | Hides it — the section stays on the page and registered.                                                                  |
| `arrayIndex`      | Appends a `#N` suffix to the title.                                                                                       |
| `optional`        | When `true` and not enabled, the empty state renders instead of the section.                                              |
| `optionalEnabled` | Gates the empty state — it shows when `optional && !optionalEnabled`.                                                     |
| `onAdd`           | Sets the value. With it (and no `empty` of your own) the empty state is the "Add …" box `AsObject` shows.                 |
| `locked`          | Disables that "Add …" button — pass it for a disabled / read-only field.                                                  |
| `isDirty`         | Paints `data-dirty=""` on the section root **and** its heading, driving the change-tracking accent.                       |

`level` drives both the visual variant and the heading tag:

| `level`           | Variant     | Chrome                                                                                     |
| ----------------- | ----------- | ------------------------------------------------------------------------------------------ |
| `0`               | **island**  | A card, for a form that is itself an array. Starts open, and is not in the sections store. |
| `1, 3, 5…` (odd)  | **section** | Clickable `<summary>`, top divider, `<h3>` at level ≤ 1 else `<h4>`.                       |
| `2, 4, 6…` (even) | **island**  | Padded card with an even/odd background layer alternating by depth.                        |

::: vue

For a standalone top-level section, pass `level: 1`. If instead you're building
a container renderer that mounts a structured field's children itself (a tabbed
shell, side-nav), don't hardcode a level — read and bump it relative to the
parent with [`useAsLevel` / `provideAsNestedLevel`](/forms/custom-components#level-alternation)
(or `AsIterator`'s `:levels` prop) so the alternation stays correct at any depth.

:::

::: react

For a section of its own at the top, pass `level={1}`. In a component that lays out
other fields, take the level of the place, `useAsLevel()`, and let
[`<AsIterator levels={1}>`](/forms/custom-components-react#components-that-hold-other-fields)
count on, so that sections and islands alternate at any depth.

:::

::: vue

## Slots

Every header slot renders **inside `<summary>`**.

| Slot           | Renders                                                                                     |
| -------------- | ------------------------------------------------------------------------------------------- |
| `title-extras` | Inline, right after the title text.                                                         |
| `badges`       | After the title row.                                                                        |
| `actions`      | Header action buttons. ⚠ Always visible, **even when collapsed** (it lives in `<summary>`). |
| `body`         | The section content.                                                                        |
| `empty`        | Your own empty state, in place of the "Add …" box. The `error` shows below it.              |

:::

::: react

## What goes where

| Prop          | Renders                                                                                         |
| ------------- | ----------------------------------------------------------------------------------------------- |
| `titleExtras` | Right after the title.                                                                          |
| `badges`      | After the title row.                                                                            |
| `actions`     | Buttons in the header. They show **also while the section is closed**: they are in `<summary>`. |
| `children`    | The content.                                                                                    |
| `empty`       | Your own empty state, in place of the "Add …" box. The `error` shows below it.                  |

:::

## Marking a changed section

`AsObject` / `AsArray` / `AsTuple` forward the `isDirty` prop
they receive from `AsField` straight into `AsCollapsible`. A custom container
renderer should do the same:

::: vue

```vue
<AsCollapsible :level="props.level ?? 1" :path="props.path" :is-dirty="props.isDirty">
```

:::

::: react

```tsx fragment
<AsCollapsible level={level ?? 1} path={path} isDirty={isDirty}>
```

:::

Only the root `<details>` and the heading get `data-dirty` — descendants never
do, so one changed leaf doesn't make every label inside the section look
modified. The styling hook lives in `@atscript/ui-styles`
(`as-collapsible-section` / `as-collapsible-island` / `as-collapsible-title*`);
see [Change tracking](/forms/change-tracking#sections-light-up-too).

## Header actions only when expanded

Because `actions` renders in `<summary>`, it shows whether the section is
open or closed. For an action that should appear only when the section is
expanded, either put it in the body, or ask whether the section is open:

::: vue

```vue
<script setup lang="ts">
import { AsCollapsible, useAsNestedSectionsStore } from "@atscript/vue-form";

const props = defineProps<{ path: string }>();
const sections = useAsNestedSectionsStore();
</script>

<template>
  <AsCollapsible :level="1" :path="props.path" title="Active sessions">
    <template #actions>
      <button v-if="sections?.isOpen(props.path)" type="button">Log out all others</button>
    </template>
    <template #body><!-- … --></template>
  </AsCollapsible>
</template>
```

:::

::: react

```tsx
import { AsCollapsible, useAsNestedSections } from "@atscript/react-form";

export function Sessions({ path }: { path: string }) {
  const { isOpen } = useAsNestedSections();
  return (
    <AsCollapsible
      level={1}
      path={path}
      title="Active sessions"
      actions={isOpen(path) && <button type="button">Log out all others</button>}
    >
      …
    </AsCollapsible>
  );
}
```

:::

## Participating in expand/collapse & auto-open

On mount (when `level` is 1 or more and `path` is set), `AsCollapsible`
registers its `path` with the shared sections store, so it joins the form's
**Expand all / Collapse all** and **error-driven auto-open**, and shows a
descendant-error-count badge when collapsed. It has to be inside a form for
that. See [Nested Objects](/forms/nested-objects#error-aware-auto-open).

## Full-bleed dividers in a padded card

A **section** (odd `level`) draws only top/bottom dividers, so it inlines into
the surrounding form. By default those dividers stop at the padded content box
of whatever wraps the section. Set the inherited `--as-inset` CSS variable to
the wrapper's horizontal padding and the dividers full-bleed to its edges,
while the section's own title and fields stay aligned inside the padding.

**Nested inside an island — automatic.** Each **island** (even `level`)
declares `--as-inset` equal to its own padding, so a section nested in it
bleeds its dividers to the island's inner edges with no extra work.

**A whole form inside your own card — opt in.** Set `--as-inset` on the card
to match its horizontal padding:

::: vue

```vue
<div class="layer-0 border-1 rounded-r2 p-$m [--as-inset:1em]">
  <AsForm :def="def" :form-data="formData" :types="types" />
</div>
```

:::

::: react

```tsx fragment
<div className="layer-0 border-1 rounded-r2 p-$m [--as-inset:1em]">
  <AsForm def={def} formData={formData} types={types} />
</div>
```

:::

`p-$m` is `1em`, so `[--as-inset:1em]` matches it. Top-level section dividers
now span the card's edges; plain fields and nested islands stay inside the
padding. For a different padding token, set `--as-inset` to that value (e.g.
`[--as-inset:var(--card-spacing)]` with Vunor's `card`). When `--as-inset` is
unset it resolves to `0px`, so nothing changes — the feature is opt-in, and
only the **section** variant bleeds; the **island** keeps its full border.

## DOs and DON'Ts

- **DO pick a unique `path`.** The store keys open-state by `path`. A `path`
  that collides with a real form-field path shares that field's open-state.
  For standalone use, choose a stable key that won't clash with any dotted
  field path in your form.
- **DON'T expect `actions` to hide when collapsed.** It renders in
  `<summary>`, so it's always visible. Use the body or the check above for
  expanded-only actions.

::: vue

- **DO bind `:class="props.class"` yourself** when used as a custom
  `@ui.form.component`. `AsCollapsible` is a **bare root** — it has no
  `AsFieldShell` — so it does **not** auto-apply the field's grid
  placement. The bare-root rule is covered in
  [Custom Components](/forms/custom-components).

:::

::: react

- **DO pass `className` on** in a component of `@ui.form.component`:
  `AsCollapsible` is the root element then, and the class holds the field's
  place in the grid. See
  [Without the shell](/forms/custom-components-react#bare-root).

:::

- **DO match `--as-inset` to the wrapper's horizontal padding** when you wrap
  a form for full-bleed dividers. Larger than the padding overflows the card;
  smaller leaves the divider short. The value is `em`-based, so keep the card
  and form at the same font size.

## See also

- [Nested Objects](/forms/nested-objects) — the automatic `AsObject` chrome
  and the shared sections store.

::: vue

- [Custom Components](/forms/custom-components) — the `TAsComponentProps`
  contract and the bare-root class rule.
- [API reference](/api/vue-form#ascollapsible) — full prop and slot
  signatures.

:::

::: react

- [Custom Components](/forms/custom-components-react) — the props of a field
  component.
- [API reference](/api/react-form#ascollapsible) — all props.

:::
