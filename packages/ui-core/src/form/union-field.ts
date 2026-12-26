import type { FormFieldDef, FormUnionFieldDef } from "@atscript/ui";
import { deepEqual, detectUnionVariant, isUnionField, markUnionVariant } from "@atscript/ui";
import { computed, ref, toRaw, type ComputedRef, type Ref } from "../reactivity";
import type { FieldScope, FormHandle } from "./context";
import { createFieldAccess, isLocked, isMovingRows, writeReported } from "./field-access";
import { switchOf } from "./optional-field";
import type { TFormState } from "./types";

export interface UseAsUnionReturn {
  unionField: ComputedRef<FormUnionFieldDef | undefined>;
  hasMultipleVariants: ComputedRef<boolean>;
  localUnionIndex: Ref<number>;
  innerField: ComputedRef<FormFieldDef | undefined>;
  changeVariant: (newIndex: number) => void;
  optionalEnabled: ComputedRef<boolean>;
}

/** What a union field reads: the props its component gets (reactive ones are followed). */
export interface UnionFieldProps {
  field?: FormFieldDef;
  model?: { value: unknown };
  optional?: boolean;
}

/** What the controls of a union wrote last through its `model`, by the model of a rendered field. */
const ownWrites = new WeakMap<object, { value?: unknown }>();

/** Tells the union of `model` what its own control is about to write: it keeps its variant. */
export function noteOwnWrite(model: object, write: { value?: unknown }): void {
  ownWrites.set(model, write);
}

/** What the data holds behind the `model` of a union whose inputs show another text (an amount). */
const storedModels = new WeakMap<object, { value: unknown }>();

/** Tells the union of `model` where its stored value is read and written. */
export function noteStored(model: object, stored: { value: unknown }): void {
  storedModels.set(model, stored);
}

interface UnionAround {
  field: FormUnionFieldDef;
  /** Tells the union what an input of its variant is about to write ({@link noteOwnWrite}). */
  noteWrite: (value: unknown) => void;
  /** The user has emptied that input and is still in it: the union shows, though it is unset. */
  stay: () => void;
  /** The user has left that input: a variant that has got no value is not there any more. */
  leave: () => void;
}

/** The union by the field it shows for its variant ({@link UseAsUnionReturn.innerField}). */
const unions = new WeakMap<FormFieldDef, UnionAround>();

/** The union whose variant `field` stands for: its value is the union's. */
export const unionOf = (field: FormFieldDef): UnionAround | undefined => unions.get(toRaw(field));

/**
 * The variants of the objects and arrays a form shows, so that one keeps its variant while its
 * fields are edited and fail their rules: in the next row of an array too, or mounted again.
 */
const shownVariants = new WeakMap<TFormState, WeakMap<object, number>>();

interface HeldVariant {
  value: unknown;
  index: number;
  /** What the variants held when the user left them, for a switch back. */
  left: Map<number, unknown>;
}

/**
 * The union field at `scope`. It shows the variant its value has, also of one that arrives later
 * or that the app replaces; what the union's own controls write keeps the variant. Switched back,
 * a variant has the user's work again instead of fresh defaults, until the app brings other data.
 * A locked union — disabled or read-only, its own or a parent's (as an array) — cannot be
 * switched: `changeVariant` does nothing.
 */
export function createUnionField(
  form: FormHandle,
  scope: FieldScope,
  props: UnionFieldProps,
): UseAsUnionReturn {
  const { path: pathPrefix } = scope;
  const { emptyValueOf } = createFieldAccess(form, scope);
  const locked = isLocked(scope);

  const unionField = computed(() =>
    props.field && isUnionField(props.field) ? (props.field as FormUnionFieldDef) : undefined,
  );

  const hasMultipleVariants = computed(
    () => unionField.value !== undefined && unionField.value.unionVariants.length > 1,
  );

  let variants = shownVariants.get(form.state);
  if (!variants) shownVariants.set(form.state, (variants = new WeakMap()));
  const known = variants;

  const isObject = (value: unknown): value is object => typeof value === "object" && value !== null;

  function hold(value: unknown, index: number, left: HeldVariant["left"]): HeldVariant {
    if (isObject(value)) known.set(value, index);
    return { value, index, left };
  }

  function isOwn(value: unknown): boolean {
    const own = props.model && ownWrites.get(toRaw(props.model));
    // A model an app wraps around the field's: only an object says what it is.
    if (!own) return !isObject(value);
    return "value" in own && Object.is(toRaw(own.value), value);
  }

  /** What is held now that the value is `value`. */
  function follow(value: unknown, last?: HeldVariant): HeldVariant {
    if (last && Object.is(value, last.value)) return last;
    // A copy (a rebase, an app that replaces the whole data at each change) is no other data.
    if (last && (isOwn(value) || (isObject(value) && deepEqual(value, last.value)))) {
      return hold(value, last.index, last.left);
    }
    const index =
      (isObject(value) ? known.get(value) : undefined) ??
      (value == null ? unionField.value?.startVariant : undefined) ??
      detectUnionVariant(value, unionField.value?.unionVariants ?? []);
    return hold(value, index, new Map());
  }

  const storedModel = () => props.model && (storedModels.get(toRaw(props.model)) ?? props.model);

  const switchedOn = switchOf(props.model);

  let held: HeldVariant | undefined;
  /** Tells of a variant chosen while the value stays as it is. */
  const chosen = ref(0);

  const localUnionIndex = computed<number>({
    get() {
      void chosen.value;
      const value = toRaw(storedModel()?.value);
      if (!held || !isMovingRows()) held = follow(value, held);
      return held.index;
    },
    set(index) {
      held = hold(toRaw(storedModel()?.value), index, held?.left ?? new Map());
      chosen.value++;
    },
  });

  const currentVariant = computed(() => {
    const variants = unionField.value?.unionVariants;
    if (!variants) return undefined;
    return variants[localUnionIndex.value] ?? variants[0];
  });

  // Synthesized field for the active variant — AsUnion dispatches it to the
  // matching component (AsObject for `def`-style, AsField for `itemField`-style).
  const innerField = computed<FormFieldDef | undefined>(() => {
    const variant = currentVariant.value;
    const union = unionField.value;
    const shown = variant?.def?.rootField ?? variant?.itemField;
    if (!union || !shown) return undefined;
    const field: FormFieldDef = { ...shown, path: "", name: variant?.def ? union.name : "" };
    unions.set(field, {
      field: union,
      noteWrite: (value) => props.model && noteOwnWrite(toRaw(props.model), { value }),
      stay() {
        if (switchedOn && props.optional) switchedOn.value = true;
      },
      leave() {
        if (switchedOn) switchedOn.value = false;
      },
    });
    return field;
  });

  function changeVariant(newIndex: number) {
    if (locked.value) return;
    const model = storedModel();
    const last = localUnionIndex.value;
    const left = new Map(held?.left);
    // Only what the user worked on: null/undefined would hide the variant's empty value later.
    if (model?.value != null) left.set(last, model.value);
    const variant = unionField.value?.unionVariants[newIndex];
    if (variant && model) {
      const value =
        variant.fixedValue ?? left.get(newIndex) ?? emptyValueOf(variant.type, pathPrefix.value);
      if (switchedOn) switchedOn.value = !!props.optional && value === undefined;
      markUnionVariant(value, newIndex);
      held = hold(toRaw(value), newIndex, left);
      writeReported(() => {
        model.value = value;
      });
    }
    localUnionIndex.value = newIndex;
    form.change("union-switch", pathPrefix.value, model?.value);
  }

  // Treat both undefined and null as "unset" — DB-roundtripped null (SQL NULL) must render the empty-state placeholder, not the variant picker.
  // A variant just added that starts without a value (a number) shows its empty input.
  const optionalEnabled = computed(() => props.model?.value != null || !!switchedOn?.value);

  return {
    unionField,
    hasMultipleVariants,
    localUnionIndex,
    innerField,
    changeVariant,
    optionalEnabled,
  };
}
