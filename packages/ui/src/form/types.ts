import type { TAtscriptAnnotatedType } from "@atscript/typescript/utils";
import type { ValueHelpInfo } from "../value-help/types";
import type { AsUiMessageCode } from "../messages";

export type { TFormEntryOptions } from "../value-help/types";

/** Form action metadata — the action id and display label. */
export interface TFormAction {
  id: string;
  label: string;
}

/**
 * A single form field definition — thin pointer to the ATScript prop.
 *
 * All metadata (label, disabled, options, etc.) lives in `prop.metadata`
 * and is resolved on demand via resolve utilities.
 *
 * @typeParam V - The type of its value; known for a field from `fieldOf`
 */
export interface FormFieldDef<V = unknown> {
  /** Dot-separated path relative to the parent data context. `''` = root. */
  path: string;
  /** The prop the field edits — on a create form an optional view of a `@db.default*` one (see `CreateFormDefOptions.mode`). */
  prop: TAtscriptAnnotatedType;
  /**
   * Render-key the renderer dispatches on. For structured kinds (array,
   * object, tuple, multi-variant union) this stays the kind name so that
   * `isArrayField`/`isObjectField`/`isUnionField`/`isTupleField` keep
   * working downstream (validator resetValue, child path provide, AsArray
   * recursion). Primitives may store an `@ui.form.type`/`@ui.type`
   * override here directly — for those there is no structural behaviour
   * to preserve.
   */
  type: string;
  /**
   * Optional `@ui.form.type` (or `@ui.type`) override for structured
   * kinds. When set, the renderer looks this up in the `types` map FIRST
   * and falls back to `type` only when the map has no entry. Letting the
   * override live in a separate field keeps the structural type guards
   * (`isArrayField` et al.) on `type` honest while still allowing a
   * consumer to attach a flat custom widget to e.g. a `string[]`.
   */
  customType?: string;
  /**
   * `@ui.form.component` — the name of the component that renders the field
   * (`components[name]`, first in `resolveComponent`'s order), read once
   * while the def is built.
   */
  component?: string;
  phantom: boolean;
  name: string;
  /** True when no `ui.form.fn.*` or `ui.table.fn.*` metadata keys exist: nothing of the field is computed. */
  allStatic: boolean;
  /**
   * `@ui.form.pushDown` — render this field below the submit button in its
   * own grid, instead of in the main field grid above submit. Set on
   * top-level form fields (typically secondary `ui.action` links). The field
   * stays in `fields[]` for validation/data; only the place where it renders moves.
   */
  pushDown: boolean;
  /**
   * Value-help target for an FK field — `{ url, targetField }` resolved once by
   * `extractValueHelp` while the def is built (mirrors
   * `ColumnDef.valueHelpInfo` on the table side). `undefined` for every field
   * that is not an FK. Renderers read this instead of re-walking the
   * annotations per field, which also keeps the annotation dependency out of
   * the component layer.
   */
  valueHelpInfo?: ValueHelpInfo;
  /**
   * A property of an object (at any depth: a nested object, an object row of
   * an array) that the form renders as a value-help picker. A new form leaves
   * it unset; a required one left unpicked fails with code `REQUIRED`, `""`
   * included for a string foreign key (pass it to `createFieldValidator` as
   * `picker`). An array item, a tuple position and a union-typed field are
   * none.
   */
  picker?: true;
  /**
   * Server-owned field: a server-computed one read from the type metadata
   * (`@db.column.derived`, `@db.compute`, `@db.compute.host`), a served field
   * `/meta` marks `readOnly` (`CreateFormDefOptions.metaFields`),
   * or a field a compiled `@db.view.writable` view declares itself (a join
   * column) — unless the form writes it itself (a pick's fill
   * target, `@ui.form.fn.value`, `@ui.form.fn.readonly`) — and a field the
   * form's write may not set (`CreateFormDefOptions.mode`: an edit form's
   * update stamp; `@db.writable.*`). Every field below a server-owned object,
   * array, tuple or union is server-owned too. Rendered read-only, never
   * required, exempt from form validation, never sent and never a change (the
   * server drops, overwrites or refuses a written value).
   */
  derived?: true;
  /**
   * `/meta` marks it `readOnly`, but the form writes it itself, so it is not {@link derived}: it is
   * sent when it changed, never beside another change.
   *
   * @internal
   */
  servedReadOnly?: true;
  /** An object it is in, one shown without a section of its own, is `@meta.readonly`. */
  inReadonly?: true;
  /**
   * The path of the optional object it is in, when that is shown without a section of its own: while
   * the data does not have it, the field is not validated.
   */
  inOptional?: string;
  /**
   * The enclosing prop whose `@ui.literalLabel` labels also apply to this
   * field's values: the array prop of an item field (`flags: boolean[]`) or the
   * union prop of a variant (`active: boolean | null`). Set only when that prop
   * declares labels; pass it to `resolveOptions` as `labelsFrom`.
   */
  labelsFrom?: TAtscriptAnnotatedType;
  /**
   * The enclosing prop whose `@db.amount.minor` applies to this field's value:
   * the array prop of an item field (`fees: number.int[]`) or the union prop of a
   * variant (`total: number.int | null`). Set only when that prop declares one.
   */
  amountFrom?: TAtscriptAnnotatedType;
  /** Only a type, never set: carries `V`. */
  readonly __value?: V;
}

/**
 * Complete form definition — produced by createFormDef().
 * Form-level metadata (title, submit) resolved on demand via resolveFormProp.
 *
 * One of two forms, `cond ? orderDef : userDef`, gets the type of the first: write
 * `const def: FormDef = …` when `fieldOf` is not to take it for that form.
 *
 * @typeParam TData - The type of the form's data, for `fieldOf`
 */
export interface FormDef<TData = unknown> {
  type: TAtscriptAnnotatedType;
  /** Root field representing the entire form. For interface types this is `type='object'`; for single-type forms it is a leaf field. */
  rootField: FormFieldDef;
  fields: FormFieldDef[];
  /**
   * Render partition of `fields` by `@ui.form.pushDown`, precomputed once so
   * the renderer never re-scans per frame. `mainFields` (above submit) plus
   * `pushDownFields` (below submit) cover `fields` exactly once. In the common
   * case nothing is pushed down: `mainFields === fields` (same ref) and
   * `pushDownFields` is empty.
   */
  mainFields: FormFieldDef[];
  pushDownFields: FormFieldDef[];
  flatMap: Map<string, TAtscriptAnnotatedType>;
  /**
   * Set when `type` was served already translated (`deserializeServedType`): a
   * renderer then skips translating the type's texts with the app's `t`.
   * Present on the form's own def only.
   */
  served?: true;
  /**
   * Set when the def was built with `createFormDef(type, { mode: "edit" })`:
   * the form edits a stored record. An emptied optional field then holds its
   * empty value (business mode, see `emptiedValue`). Present on the form's
   * own def only.
   */
  edit?: true;
  /**
   * Only a type, never set: carries `TData` for {@link fieldOf}. As a def, not as a value of the
   * type: so the defs of two forms are assignable to each other, and one `ref` or `Map` holds both.
   */
  readonly __data?: () => FormDef<TData>;
}

// ── Array, Object, Union, Tuple extensions ───────────────────

/** One branch of a union type — used by union fields and union array items. */
export interface FormUnionVariant {
  /**
   * Display label — from `@meta.label`, for a {@link fixedValue} from `@ui.literalLabel`, or
   * auto-generated (e.g. "1. String")
   */
  label: string;
  /**
   * The declared text `label` ends with. Translate it at render time
   * (`userText`) — a definition is built once for every locale and for texts
   * a server already translated.
   */
  labelText?: string;
  /**
   * The UI text code of an auto-generated label's type name
   * (`UI_FORM_TYPE_STRING`); `label` ends with its English text. Render the
   * name in the UI locale with it.
   */
  labelCode?: AsUiMessageCode;
  /** The annotated type for this variant */
  type: TAtscriptAnnotatedType;
  /** Pre-built FormDef for object variants (undefined for primitives) */
  def?: FormDef;
  /** Pre-built field def for primitive variants (undefined for objects) */
  itemField?: FormFieldDef;
  /** Design type for primitive variants ('string', 'number', 'boolean') */
  designType?: string;
  /**
   * The only value of this variant (`'not_yet'` in `string.day | 'not_yet'`): choosing the variant
   * is all there is to do, so show no input for it. `undefined` for every other variant.
   */
  fixedValue?: string | number | boolean;
}

/** Extended field def for array-typed fields. */
export interface FormArrayFieldDef extends FormFieldDef {
  /** ATScript annotated type of array items (from TAtscriptTypeArray.of) */
  itemType: TAtscriptAnnotatedType;
  /** Pre-built template field def for items (path=''). */
  itemField: FormFieldDef;
  /**
   * `@expect.array.uniqueItems` — its own, or its union's on a `T[] | null`
   * variant: a control that takes free entries (`tags`) refuses a duplicate.
   */
  uniqueItems: boolean;
  /** The items are numbers: a free-entry control converts the typed text. */
  numericItems: boolean;
}

/** Extended field def for object (interface/type) nested fields. */
export interface FormObjectFieldDef extends FormFieldDef {
  /** Pre-built FormDef for the nested object's fields */
  objectDef: FormDef;
  /**
   * Of a related row (`@db.rel.to`): the paths of the foreign key that points to it, beside the
   * field's own `path`.
   *
   * @internal Shared with `@atscript/ui-core`.
   */
  keyPaths?: string[];
}

/** Extended field def for union fields — standalone union props and union array items. */
export interface FormUnionFieldDef extends FormFieldDef {
  /** Available union branches. */
  unionVariants: FormUnionVariant[];
  /**
   * The variant a new array row was added as, while its value cannot show it (a number starts
   * unset).
   *
   * @internal Shared with `@atscript/ui-core`.
   */
  startVariant?: number;
}

/** Extended field def for tuple fields — fixed-length with typed positions. */
export interface FormTupleFieldDef extends FormFieldDef {
  /** Pre-built field defs, one per tuple position. */
  itemFields: FormFieldDef[];
}

/** Type guard: checks if a field def is an array field. */
export function isArrayField(field: FormFieldDef): field is FormArrayFieldDef {
  return field.type === "array";
}

/** Type guard: checks if a field def is an object field. */
export function isObjectField(field: FormFieldDef): field is FormObjectFieldDef {
  return field.type === "object";
}

/** Type guard: checks if a field def is a union field. */
export function isUnionField(field: FormFieldDef): field is FormUnionFieldDef {
  return field.type === "union";
}

/** Type guard: checks if a field def is a tuple field. */
export function isTupleField(field: FormFieldDef): field is FormTupleFieldDef {
  return field.type === "tuple";
}

/** An object, array, tuple or union field: one holding other fields, which no input empties. */
export function holdsFields(field: FormFieldDef): boolean {
  return isObjectField(field) || isArrayField(field) || isTupleField(field) || isUnionField(field);
}

/**
 * The field defs directly below `field`: an object's fields, an array's item,
 * a tuple's items, each union variant's fields and item. A recursive type's
 * def graph is cyclic: a walk over it tracks the fields it has seen.
 */
export function childFields(field: FormFieldDef): FormFieldDef[] {
  if (isObjectField(field)) return field.objectDef.fields;
  if (isArrayField(field)) return [field.itemField];
  if (isTupleField(field)) return field.itemFields;
  if (!isUnionField(field)) return [];
  const children: FormFieldDef[] = [];
  for (const v of field.unionVariants) {
    if (v.def) children.push(...v.def.fields);
    if (v.itemField) children.push(v.itemField);
  }
  return children;
}
