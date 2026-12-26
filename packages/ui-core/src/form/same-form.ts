import {
  deepEqual,
  isArrayField,
  isObjectField,
  isTupleField,
  isUnionField,
  userText,
  UI_ARRAY_ADD_LABEL,
  UI_ARRAY_REMOVE_LABEL,
  UI_FORM_ACTION,
  UI_FORM_FN_HIDDEN,
  UI_FORM_HIDDEN,
  UI_FORM_HINT,
  UI_FORM_LABEL_SINGULAR,
  UI_FORM_OPTIONS,
  UI_FORM_PLACEHOLDER,
  UI_FORM_PREFIX,
  UI_FORM_SUBMIT_TEXT,
  UI_FORM_SUFFIX,
  UI_NAV_GROUP,
  type FormDef,
  type FormFieldDef,
  type FormUnionVariant,
} from "@atscript/ui";
import type { TAtscriptTypeFinal } from "@atscript/typescript/utils";

type Prop = FormFieldDef["prop"];

/**
 * Where the `@ui.*` annotations hold a text: as their value, or in fields of it. `userText` knows
 * those only once a module compiled with them is loaded, which an app of served types has none of.
 */
export const UI_TEXTS: ReadonlyMap<string, true | readonly string[]> = new Map<
  string,
  true | readonly string[]
>([
  [UI_FORM_PLACEHOLDER, true],
  [UI_FORM_HINT, true],
  [UI_FORM_SUBMIT_TEXT, true],
  [UI_FORM_LABEL_SINGULAR, true],
  [UI_FORM_PREFIX, true],
  [UI_FORM_SUFFIX, true],
  [UI_NAV_GROUP, true],
  [UI_ARRAY_ADD_LABEL, true],
  [UI_ARRAY_REMOVE_LABEL, true],
  [UI_FORM_OPTIONS, ["label"]],
  [UI_FORM_ACTION, ["label"]],
  ["ui.literalLabel", ["label", "description"]],
]);

const NO_TEXT = () => "";

/** The metadata value `key` with every text in it empty. */
function withoutTexts(key: string, value: unknown): unknown {
  const fields = UI_TEXTS.get(key);
  if (!fields) return userText(key, value, NO_TEXT);
  if (fields === true) return "";
  const strip = (item: unknown) =>
    typeof item === "object" ? { ...item, ...Object.fromEntries(fields.map((f) => [f, ""])) } : "";
  return Array.isArray(value) ? value.map(strip) : strip(value);
}

/** Whether two props are one, or two views of one (that of a field a database fills is a view). */
const isOneProp = (a: Prop, b: Prop) =>
  a === b || (a.type === b.type && a.metadata === b.metadata && !a.optional === !b.optional);

/** Whether two props differ in nothing but texts. */
function isSameProp(a: Prop, b: Prop): boolean {
  if (isOneProp(a, b)) return true;
  const own = (prop: Prop) => {
    const { kind, designType, value } = prop.type as Partial<TAtscriptTypeFinal>;
    return [kind, designType, value, !!prop.optional];
  };
  if (!deepEqual(own(a), own(b)) || a.metadata.size !== b.metadata.size) return false;
  for (const [key, value] of a.metadata as Map<string, unknown>) {
    if (!(b.metadata as Map<string, unknown>).has(key)) return false;
    // Its target comes with texts of its own: `valueHelpInfo` says what counts.
    if (key === "ui.valueHelp") continue;
    const other = (b.metadata as Map<string, unknown>).get(key);
    if (!deepEqual(withoutTexts(key, value), withoutTexts(key, other))) return false;
  }
  return true;
}

/**
 * Whether `b` is the field `a` read again: the two differ in nothing but texts, as when its type is
 * served in another language. Then what was made for `a` goes on with `b`. Where the field is (its
 * `path`, which moves with an array row) is left out, and so are the fields inside it, which are
 * compared where they are rendered; the variants of a union count, as the union renders them.
 */
export function isSameField(a: FormFieldDef, b: FormFieldDef): boolean {
  if (a === b) return true;
  return (
    a.type === b.type &&
    a.customType === b.customType &&
    a.component === b.component &&
    a.derived === b.derived &&
    a.picker === b.picker &&
    a.inReadonly === b.inReadonly &&
    a.inOptional === b.inOptional &&
    deepEqual(a.valueHelpInfo, b.valueHelpInfo) &&
    isSameProp(a.prop, b.prop) &&
    (!isUnionField(a) ||
      !isUnionField(b) ||
      isEach(a.unionVariants, b.unionVariants, (x, y) => isSameField(shownFor(x), shownFor(y))))
  );
}

/**
 * Whether `b` is the field `a` of a def made again from the same type, with the fields inside it:
 * `createFormDef(OrderForm)` in a template makes one at every render. Then `a` can go on.
 */
export function isUnchangedField(
  a: FormFieldDef,
  b: FormFieldDef,
  seen: Set<FormFieldDef> = new Set(),
): boolean {
  if (a === b || seen.has(a)) return true;
  seen.add(a);
  return (
    a.path === b.path &&
    a.name === b.name &&
    (a.labelsFrom === b.labelsFrom ||
      (!!a.labelsFrom && !!b.labelsFrom && isOneProp(a.labelsFrom, b.labelsFrom))) &&
    isOneProp(a.prop, b.prop) &&
    isSameField(a, b) &&
    isEach(inside(a), inside(b), (x, y) => isUnchangedField(x, y, seen))
  );
}

/** The field a union renders for a variant. */
const shownFor = (variant: FormUnionVariant) => (variant.def?.rootField ?? variant.itemField)!;

function isEach<T>(a: readonly T[], b: readonly T[], same: (a: T, b: T) => boolean): boolean {
  return a.length === b.length && a.every((item, i) => same(item, b[i]!));
}

/**
 * Whether `next` is the form `def` read again: after a switch of the language, or a refresh of the
 * metadata, its type is another object, and the fields go on. It has the same name (the `id` of its
 * type) and the same fields in the same places. Without a name, its fields may differ in texts only.
 *
 * What a single input shows may differ: it is made anew by itself (see {@link isSameField}).
 */
export function isSameForm(def: FormDef, next: FormDef): boolean {
  if (def.type === next.type) return isAsLocked(def.rootField, next.rootField, new Set());
  return (
    def.type.id === next.type.id &&
    def.edit === next.edit &&
    isSameTree(def.rootField, next.rootField, new Set()) &&
    (def.type.id !== undefined || isEach(def.fields, next.fields, isSameField))
  );
}

/**
 * Whether the fields at and below two fields are in the same places. What holds other fields has to
 * be the same field, as those inside depend on it.
 */
function isSameTree(a: FormFieldDef, b: FormFieldDef, seen: Set<FormFieldDef>): boolean {
  if (a === b || seen.has(a)) return true;
  seen.add(a);
  if (a.path !== b.path) return false;
  if (!HIDES.every((key) => deepEqual(metaOf(a, key), metaOf(b, key)))) return false;
  if (holding(a) !== holding(b)) return false;
  if (!holding(a)) return true;
  const same = (x: FormFieldDef, y: FormFieldDef) => isSameTree(x, y, seen);
  return isSameField(a, b) && isEach(byPath(inside(a)), byPath(inside(b)), same);
}

/**
 * For two defs of one type, made with other options (the `metaFields` of `/meta`, the mode): whether
 * the fields that hold others are the server's own (`derived`) in both, or in none.
 */
function isAsLocked(a: FormFieldDef, b: FormFieldDef, seen: Set<FormFieldDef>): boolean {
  if (a === b || seen.has(a) || !holding(a)) return true;
  seen.add(a);
  const same = (x: FormFieldDef, y: FormFieldDef) => isAsLocked(x, y, seen);
  return a.derived === b.derived && isEach(inside(a), inside(b), same);
}

const HIDES = [UI_FORM_HIDDEN, UI_FORM_FN_HIDDEN];
const metaOf = (field: FormFieldDef, key: string) =>
  (field.prop.metadata as Map<string, unknown>).get(key);

const HOLDS_FIELDS = [isObjectField, isArrayField, isTupleField, isUnionField];
/** What kind of field that holds others this is; `undefined` for an input. */
const holding = (field: FormFieldDef) =>
  isListInput(field) ? undefined : HOLDS_FIELDS.find((holds) => holds(field));

/** Whether the field is a list that one input edits: a multiselect, or tags. */
export const isListInput = (field: FormFieldDef): boolean =>
  isArrayField(field) &&
  field.component === undefined &&
  (field.customType === "multiselect" || field.customType === "tags");

/** The fields directly below one. */
function inside(field: FormFieldDef): readonly FormFieldDef[] {
  if (isArrayField(field)) return [field.itemField];
  if (isTupleField(field)) return field.itemFields;
  if (isUnionField(field)) return field.unionVariants.map(shownFor);
  return isObjectField(field) ? field.objectDef.fields : [];
}

/** The order of an object's fields counts for nothing. */
const byPath = (fields: readonly FormFieldDef[]) =>
  fields.toSorted((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
