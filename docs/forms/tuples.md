---
outline: deep
---

# Tuples

Fixed-length positional arrays in `.as` types — `[A, B, C]` — render
through the `AsTuple` default. Each position has a fixed type; the
tuple auto-pads to its declared length on mount.

## Declaring a tuple

```atscript
@meta.label 'Brand color'
@meta.description 'RGB channel triple, 0-255.'
logoRgb: [number, number, number]
```

Annotations go on the tuple prop as a whole — tuple positions do not
take annotations of their own. The prop's `@meta.label` /
`@meta.description` label the whole group.

The default `AsTuple` renderer renders one field per position, so each position is labelled with
its type name plus a 1-based index suffix: `Number #1`, `Number #2`,
`Number #3`. When the positions need meaningful names (latitude /
longitude, R / G / B), use an object instead, or a
[custom tuple renderer](#custom-tuple-renderer).

## Auto-padding

When the field appears, missing positions are filled with their type's
default value — a non-optional tuple has the correct length before the
user sees it. A disabled or
read-only tuple (or one inside a disabled / read-only field) is left as
it is: a lock never writes data. It is filled when the lock lifts — a
`@ui.form.fn.disabled` / `fn.readonly` that turns false.

Optional tuples (`coords?: [number, number]`) skip the auto-pad until
the user switches them on; clearing one sets it back to `undefined`.

## Custom tuple renderer

A `RgbPicker` custom tuple — three R/G/B sliders + a live preview
swatch.

::: vue

```vue
<script setup lang="ts">
import { computed } from "vue";
import { AsFieldShell, type TAsComponentProps, useAsTuple } from "@atscript/vue-form";
import type { FormTupleFieldDef } from "@atscript/ui";

const props = defineProps<TAsComponentProps<[number, number, number] | null | undefined>>();
useAsTuple(props.field as FormTupleFieldDef);

function readChannel(idx: number): number {
  const v = props.model.value;
  if (!Array.isArray(v)) return 0;
  const n = v[idx];
  return typeof n === "number" && Number.isFinite(n) ? clamp(n) : 0;
}

function clamp(n: number): number {
  if (n < 0) return 0;
  if (n > 255) return 255;
  return Math.round(n);
}

function setChannel(idx: number, raw: number): void {
  const next: [number, number, number] = [readChannel(0), readChannel(1), readChannel(2)];
  next[idx] = clamp(raw);
  props.model.value = next;
}

const r = computed(() => readChannel(0));
const g = computed(() => readChannel(1));
const b = computed(() => readChannel(2));
const rgbCss = computed(() => `rgb(${r.value}, ${g.value}, ${b.value})`);
</script>

<template>
  <AsFieldShell v-bind="$props">
    <template #default>
      <input
        type="range"
        min="0"
        max="255"
        :value="r"
        @input="(e) => setChannel(0, +(e.target as HTMLInputElement).value)"
      />
      <input
        type="range"
        min="0"
        max="255"
        :value="g"
        @input="(e) => setChannel(1, +(e.target as HTMLInputElement).value)"
      />
      <input
        type="range"
        min="0"
        max="255"
        :value="b"
        @input="(e) => setChannel(2, +(e.target as HTMLInputElement).value)"
      />
      <div :style="{ backgroundColor: rgbCss }" />
    </template>
  </AsFieldShell>
</template>
```

Two design notes:

- **`useAsTuple` is consumed for its `fillMissing` `onMounted` hook
  only.** The per-position itemFields / clear API isn't used because
  the UI is one integrated widget rather than three nested AsField
  shells.
- **`AsFieldShell` provides the label/description/error chrome.** The
  custom renderer focuses on the value-editing UI itself.

:::

::: react

```tsx
import {
  AsFieldShell,
  useAsGroupUse,
  useAsTuple,
  type TAsComponentProps,
} from "@atscript/react-form";

type Rgb = [number, number, number];
const CHANNELS = ["Red", "Green", "Blue"];

export function RgbPicker(props: TAsComponentProps<Rgb>) {
  const { field, value, onChange, onBlur, disabled, readonly, inputId } = props;
  // Fills the positions of a new form.
  useAsTuple(field);
  const rgb = CHANNELS.map((_name, index) => value?.[index] ?? 0) as Rgb;
  return (
    <AsFieldShell {...props}>
      <div
        {...useAsGroupUse(onBlur).groupProps}
        role="group"
        aria-describedby={props.ariaDescribedBy}
      >
        {CHANNELS.map((name, index) => (
          <input
            key={name}
            id={index === 0 ? inputId : undefined}
            type="range"
            min="0"
            max="255"
            aria-label={name}
            disabled={disabled || readonly}
            value={rgb[index]}
            onChange={(event) => onChange(rgb.with(index, Number(event.target.value)) as Rgb)}
          />
        ))}
        <div style={{ backgroundColor: `rgb(${rgb.join(", ")})`, height: "2em" }} />
      </div>
    </AsFieldShell>
  );
}
```

`useAsTuple` is called for one thing it does by itself: it fills the missing
positions. The picker is one widget, so it reads and writes `value` whole, with a
new array at every change.

:::

Opt in per field with `@ui.form.component`:

```atscript
@ui.form.component 'rgb-picker'
logoRgb: [number, number, number]
```

Register in the components map:

```ts
const components = { "rgb-picker": RgbPicker };
```

::: vue

## `useAsTuple` return

```ts fragment
const {
  itemFields, // FormFieldDef[] — one per position, with index path
  positionLabeled, // boolean[] — whether each position's type resolves a @meta.label
  isOptional, // boolean — from prop.optional
  isEmpty, // ComputedRef<boolean> — value is missing / empty array
  clear, // () => void — optional tuples only; resets to undefined (not when locked)
  fillMissing, // () => void — pad to declared length (not when locked)
} = useAsTuple(field as FormTupleFieldDef);
```

The default `AsTuple` passes `array-index` only for positions whose
`positionLabeled[i]` is `false` — for a plain `[number, number]` that is
every position, so each renders as `<Type> #N`.

:::

::: react

## A field per position

`useAsTuple` also has one field for each position. Hand `arrayIndex` on, and a
position without a label of its own is called `Number #2`:

```tsx
import { AsField, AsFieldShell, useAsTuple, type TAsComponentProps } from "@atscript/react-form";

export function Coordinates(props: TAsComponentProps) {
  const { positions } = useAsTuple(props.field);
  return (
    <AsFieldShell {...props}>
      <div>
        {positions.map(({ field, arrayIndex }) => (
          <AsField key={field.path} field={field} arrayIndex={arrayIndex} />
        ))}
      </div>
    </AsFieldShell>
  );
}
Coordinates.readsValue = false;
```

The rest of what it returns: [`useAsTuple`](/api/react-form#useastuple-field-options).

:::

## Validation

Tuples participate in the regular validation pipeline: each slot is
checked against its position type at submit time, and errors use the
index path (`logoRgb.0`, `logoRgb.1`, …).

Value constraints go on the tuple prop as a whole. Use a tuple-level
`@ui.form.validate` for range checks or rules spanning several
positions (e.g. "hue in 0-359, saturation + lightness at most 100"):

```atscript
@meta.label 'HSL'
@ui.form.validate '(v) => (v[0] >= 0 && v[0] <= 359) || "Hue must be 0-359"'
@ui.form.validate '(v) => v[1] + v[2] <= 100 || "S + L must be ≤ 100"'
hsl: [number, number, number]
```

## Tuples vs arrays vs unions

| Need                                 | Use       |
| ------------------------------------ | --------- |
| Fixed-length positional, typed slots | `tuple`   |
| Variable-length, homogeneous items   | `array`   |
| One-of-N shapes, with detection      | `union`   |
| Variable-length, heterogeneous items | `union[]` |

A tuple is **not** the right shape for "two of the same thing"
(use `string[]` with `minLength: 2`, `maxLength: 2`) or for a
"struct with a fixed key set" (use an object).

## Next steps

- [Custom Components](/forms/custom-components) — the props a
  component of your own gets.
- [Unions](/forms/unions) — the other variant-aware structural field.
- [Annotations](/forms/annotations) — the full reference, including
  `@expect.*` rules used here.
