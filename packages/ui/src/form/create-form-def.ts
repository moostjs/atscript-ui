import type {
  TAtscriptAnnotatedType,
  TAtscriptDataType,
  TAtscriptTypeArray,
  TAtscriptTypeComplex,
  TAtscriptTypeObject,
} from "@atscript/typescript/utils";
import { flattenAnnotatedType } from "@atscript/typescript/utils";
import { amountOf, writableViewReadOnlyFields } from "@atscript/db/meta";
import { isNavRelation } from "@atscript/db/validator";
import type {
  FormArrayFieldDef,
  FormDef,
  FormFieldDef,
  FormObjectFieldDef,
  FormTupleFieldDef,
  FormUnionFieldDef,
  FormUnionVariant,
} from "./types";
import { childFields, isArrayField, isUnionField } from "./types";
import { declaredFieldType, getFieldMeta, hasComputedAnnotations } from "../shared/field-resolver";
import {
  DB_COLUMN_DERIVED,
  DB_COLUMN_VERSION,
  DB_COMPUTE,
  DB_COMPUTE_HOST,
  EXPECT_ARRAY_UNIQUE_ITEMS,
  META_DESCRIPTION,
  META_LABEL,
  META_READONLY,
  UI_FORM_COMPONENT,
  UI_FORM_FN_OPTIONS,
  UI_FORM_FN_READONLY,
  UI_FORM_FN_VALUE,
  UI_FORM_NS,
  UI_FORM_OPTIONS,
  UI_FORM_ORDER,
  UI_FORM_PUSH_DOWN,
  UI_TYPE,
  UI_LITERAL_LABEL,
} from "../shared/annotation-keys";
import { isPureLiteralUnion, literalLabel } from "../value-help/extract-literals";
import { extractValueHelp, isValueHelpPicker } from "../value-help/extract-ref";
import { foreignKeyPaths, isRelatedRow, isSkippedNavField } from "./skipped-nav";
import { parentPrefix } from "./path-utils";
import { dateTypeOfTags, fixedValueOf, scalarFieldType } from "./field-type";
import { isDbDefaulted, soleValueMember, unwritable } from "./db-column";
import { AS_UI_MESSAGES, type AsUiMessageCode } from "../messages";
import { isServedType } from "../i18n/model-texts";
import { isNumberValue } from "../shared/exact-number";
import { amountInfo, minorAmountOf } from "./measurement";
import { toMainUnit } from "./amount";

/** Options for {@link createFormDef}. */
export interface CreateFormDefOptions {
  /**
   * `meta.versionColumn` — the server-managed OCC version field (its LOGICAL
   * name; a `@db.column` rename changes only the storage column). Excluded
   * from `fields[]`; it stays in `flatMap`, and a loaded value in the data, so
   * an update still carries it. Default: the top-level `@db.column.version`
   * field. `false`: the form shows it, as any other field.
   * Root-table concept; not propagated into nested recursive calls.
   */
  versionColumn?: string | false;
  /**
   * `meta.fields` of the `/meta` the type came from — pass it for a form over
   * a served type. A field it marks `readOnly` (a field not in the endpoint's
   * write model — derived, computed, a writable view's own field, or one a
   * permission overlay marks) is `derived`:
   * read-only, never validated, never required, never sent. A read-only field
   * the form writes itself stays an ordinary one — one a pick fills
   * (`@ui.valueHelp.fill`), one `@ui.form.fn.value` computes, one
   * `@ui.form.fn.readonly` can make editable: it is sent, and the server drops
   * the key. Root-table concept; not propagated into nested recursive calls.
   */
  metaFields?: Record<string, { readOnly?: boolean }>;
  /**
   * What the form is for. `"edit"` — the form edits a stored row and is sent
   * as an update: an `@db.onUpdate.now` field (`number.timestamp.updated`) or
   * an `@db.onUpdate.inc` change counter, which the server sets on every
   * update and whose sent value it ignores, is then marked `derived` —
   * read-only, never validated, never sent. Applies at every depth (embedded
   * objects, objects in arrays), except for a reference to another field, an
   * element of an array of numbers, and below a tuple or a union of several
   * types, where the server does not set the field (`@db.onUpdate.inc` is
   * top-level only). `"create"` (default) — the field stays editable: the
   * server only fills it when the value is left out and it has
   * `@db.default.now`, or is an `@db.onUpdate.inc` counter (`0`).
   *
   * `"create"` makes a field the database fills when an insert leaves it out
   * — a `@db.default*`, the row's version (`@db.column.version`) — an
   * optional one: its def's `prop` is a view of the type's prop with
   * `optional: true`, so it is offered, emptied and validated as an optional
   * field, and a create leaves it out when empty. At the same places as the
   * update stamps: any depth, but not a reference to another field, an array
   * element, or below a tuple or a union of several types (the database fills
   * none there).
   *
   * `"edit"` also sets `FormDef.edit`: an emptied optional field then holds
   * its empty value (`""`, `null` or `false`; business mode, see
   * `emptiedValue`), so a whole-record update clears it too.
   *
   * A field the write may not set is `derived` as well: a
   * `@db.writable.update` field on a `"create"` form, a `@db.writable.create`
   * field on an `"edit"` form.
   */
  mode?: "create" | "edit";
}

/**
 * How the server writes the fields at a place of the def: `"create"` — an
 * insert, which fills a `@db.default*` field it leaves out; `"edit"` — an
 * update, which sets the update-stamped fields; `undefined` — below a tuple or
 * a union of several types, where it does neither; `"none"` — below a
 * server-owned (`derived`) field, where the form writes nothing: every field
 * there is `derived` too.
 */
type TWrite = "create" | "edit" | "none" | undefined;

/**
 * The object defs, and the array / union / tuple field defs, under
 * construction (innermost last). A recursive type reached again inside its own
 * build reuses the def being built, so the def graph gets a cycle instead of
 * an endless expansion: a tree's `children` items are the same def at every
 * depth, built once. A field def is reused only at the same path relative to
 * its object def, so a reused field always sits where it was built. Both are
 * per {@link TWrite}, which shapes the defs.
 */
const defsInProgress: { type: TAtscriptAnnotatedType; write: TWrite; def: FormDef }[] = [];
const fieldsInProgress: {
  prop: TAtscriptAnnotatedType;
  path: string;
  write: TWrite;
  field: FormFieldDef;
  /** Unnamed copies of `field` (see `unnamed`), filled once it is built. */
  copies: FormFieldDef[];
}[] = [];

/**
 * `field` without its name (a tuple item). A field def still under
 * construction (a recursion back to it) gets a copy filled when it is built.
 */
function unnamed(field: FormFieldDef): FormFieldDef {
  const building = fieldsInProgress.find((e) => e.field === field);
  if (!building) return { ...field, name: "" };
  const copy = { name: "" } as FormFieldDef;
  building.copies.push(copy);
  return copy;
}

/**
 * Converts an ATScript annotated type into a FormDef.
 *
 * - **Object types** (`kind === 'object'`): produces an object root with nested fields.
 * - **Non-object types** (primitive, array, union, etc.): produces a single leaf root field
 *   with `path: ''`.
 *
 * A server-computed field — `@db.column.derived`, a computed view column
 * (`@db.compute`) or a host-computed one (`@db.compute.host`) — is marked
 * `derived` straight from its metadata; a served field `/meta` marks
 * `readOnly`, from `opts.metaFields`; a field the form's write may not set
 * (an edit form's update stamp, `@db.writable.*`), from `opts.mode` (see
 * `CreateFormDefOptions.mode`). Over a compiled `@db.view.writable` view type,
 * a field the view declares itself (a join column, a computed field) is
 * `derived` as well — its controller drops it from every write. A `readOnly`
 * or own field the form writes stays an ordinary one (a pick's fill target, a
 * `@ui.form.fn.value` or `@ui.form.fn.readonly` field).
 *
 * A navigation field (`@db.rel.from` / `.to` / `.via` / `.store`) is left out unless it
 * carries a `@ui.form.*` annotation of its own (see {@link isSkippedNavField}).
 *
 * Recursive types are safe at any depth: a type reached again inside its own
 * build reuses the def being built (the def graph is cyclic, not infinite).
 * A recursive object that would otherwise render inline (no `@ui.form.*`)
 * becomes a nested object field, since inlining it would never end.
 */
export function createFormDef<T extends TAtscriptAnnotatedType>(
  type: T,
  opts?: CreateFormDefOptions,
): FormDef<TAtscriptDataType<T>> {
  const write = opts?.mode === "edit" ? "edit" : "create";
  const def = buildFormDef(type, write, opts ?? {});
  // The marks travel with the def: a renderer reads them off the def, whatever wraps it (a
  // reactive proxy loses the identity of `type`).
  if (isServedType(type)) def.served = true;
  if (write === "edit") def.edit = true;
  return def as FormDef<TAtscriptDataType<T>>;
}

/**
 * The def of an object (or a leaf) type. `root`: the caller's options, for the
 * form's own type only — nested objects get none of the root-table ones.
 */
function buildFormDef(
  type: TAtscriptAnnotatedType,
  write: TWrite,
  root?: CreateFormDefOptions,
): FormDef {
  // Non-object types: single leaf field (never pushed down)
  if (type.type.kind !== "object") {
    const rootField = createFieldDef("", type, write);
    const fields = [rootField];
    return { type, rootField, fields, mainFields: fields, pushDownFields: [], flatMap: new Map() };
  }

  // A nested def reached again inside its own build is the one being built.
  // The root's is never reused (root options shape it alone).
  if (!root) {
    const reached = defsInProgress.find((e) => e.type === type && e.write === write);
    if (reached) return reached.def;
  }

  // Object types: flatten and iterate props
  const objectType = type as TAtscriptAnnotatedType<TAtscriptTypeObject>;
  const flatMap = flattenAnnotatedType(objectType, { excludePhantomTypes: false });
  const opts: CreateFormDefOptions | undefined = root && {
    ...root,
    versionColumn: root.versionColumn ?? findVersionColumn(flatMap),
  };

  const fields: FormFieldDef[] = [];
  const rootField = {
    path: "",
    prop: type,
    type: "object",
    phantom: false,
    name: "",
    allStatic: false,
    pushDown: false,
    component: getFieldMeta(type, UI_FORM_COMPONENT),
  } as FormObjectFieldDef;
  const def: FormDef = { type, rootField, fields, mainFields: fields, pushDownFields: [], flatMap };
  rootField.objectDef = def;

  let collected: CollectedField[];
  if (!root) defsInProgress.push({ type, write, def });
  try {
    collected = collectFields(objectType, flatMap, write, opts);
  } finally {
    if (!root) defsInProgress.pop();
  }

  // Sort by `@ui.form.order` (stable: flatMap order among equals).
  collected.sort((a, b) => a.order - b.order);
  for (const c of collected) fields.push(c.field);

  // Partition by `@ui.form.pushDown` once. Common case (nothing pushed down):
  // reuse `fields` as `mainFields` to avoid a copy; only split when needed.
  if (collected.some((c) => c.pushDown)) {
    def.mainFields = [];
    for (const c of collected) (c.pushDown ? def.pushDownFields : def.mainFields).push(c.field);
  }

  return def;
}

/**
 * A top-level field of an object def, with its own prop's placement read up
 * front: a recursive field def may still be under construction here.
 */
interface CollectedField {
  field: FormFieldDef;
  order: number;
  pushDown: boolean;
}

/** Builds the top-level fields of an object def from its flattened props, unsorted. */
function collectFields(
  objectType: TAtscriptAnnotatedType<TAtscriptTypeObject>,
  flatMap: Map<string, TAtscriptAnnotatedType>,
  write: TWrite,
  opts: CreateFormDefOptions | undefined,
): CollectedField[] {
  const fields: CollectedField[] = [];
  // Paths whose children are not fields of this def: a structured field owns
  // them, or a skipped navigation field drops them. Pre-suffixed with ".".
  const structuredPrefixes = new Set<string>();
  // The objects rendered inline: what they say holds for the fields in them.
  const inline: { path: string; prop: TAtscriptAnnotatedType }[] = [];

  for (const [path, prop] of flatMap.entries()) {
    if (path === "") continue;
    if (path === opts?.versionColumn) continue;
    if (isChildOfStructured(path, structuredPrefixes)) continue;

    const originalProp = resolveOriginalProp(objectType, path) ?? prop;
    const kind = originalProp.type.kind;

    if (isSkippedNavField(originalProp)) {
      structuredPrefixes.add(path + ".");
      continue;
    }

    // Namespace objects: skip, children render inline. A recursive object
    // reached again is listed without children (`flattenAnnotatedType` does
    // not expand it), an opted-in navigation object is another table's row,
    // and an object the form's write may not set is the server's as a whole
    // (its leaves carry no flag), so each renders as a nested object field
    // instead.
    if (
      kind === "object" &&
      !isStructuredObject(originalProp) &&
      !isNavRelation(originalProp) &&
      !unwritable(originalProp, write) &&
      !isUnexpandedObject(path, originalProp, flatMap)
    ) {
      inline.push({ path, prop: originalProp });
      continue;
    }

    // Nested arrays without component: unsupported
    if (kind === "array") {
      const arrayType = originalProp.type as TAtscriptTypeArray;
      if (arrayType.of.type.kind === "array" && !getFieldMeta(originalProp, UI_FORM_COMPONENT))
        continue;
    }

    // Mark structured prefixes (pre-suffixed with "." for efficient child checks)
    if (kind === "array" || kind === "object" || kind === "union" || kind === "tuple") {
      structuredPrefixes.add(path + ".");
    }

    const field = createFieldDef(path, originalProp, write);
    if (isValueHelpPicker(originalProp)) field.picker = true;
    if (isRelatedRow(field)) {
      (field as FormObjectFieldDef).keyPaths = foreignKeyPaths(path, originalProp, flatMap);
    }
    for (const around of inline) {
      if (!path.startsWith(`${around.path}.`)) continue;
      if (getFieldMeta(around.prop, META_READONLY) !== undefined) field.inReadonly = true;
      if (around.prop.optional) field.inOptional = around.path;
    }
    fields.push({
      field,
      order: (getFieldMeta(originalProp, UI_FORM_ORDER) as number | undefined) ?? Infinity,
      pushDown: getFieldMeta(originalProp, UI_FORM_PUSH_DOWN) !== undefined,
    });
  }
  if (opts) markServerOwned(fields, objectType, opts.metaFields);
  keepWritableFills(fields);
  return fields;
}

/**
 * Marks `derived` the fields the server owns although their own metadata does
 * not say so — unless the form writes them ({@link writtenByForm}): a field
 * `/meta` marks `readOnly` (`metaFields`; see {@link servedReadOnly}), and a field a compiled
 * `@db.view.writable` view declares itself (`writableViewReadOnlyFields`, with
 * the leaves of one rendered inline). Root def only: only the root form is
 * written through the endpoint, and `metaFields` keys are root paths. The def
 * gets a copy, built again as a server-owned field (every field inside it is
 * `derived` too) over the one `collectFields` built (its `picker` flag): a
 * recursive type's field defs may be shared with nested defs.
 */
function markServerOwned(
  fields: CollectedField[],
  type: TAtscriptAnnotatedType,
  metaFields: CreateFormDefOptions["metaFields"],
): void {
  const own = writableViewReadOnlyFields(type);
  if (own.size === 0 && !metaFields) return;
  const filled = new Set<string>();
  for (const { field } of fields) {
    const parent = parentPrefix(field.path);
    for (const f of field.valueHelpInfo?.fill ?? []) filled.add(parent + f.local);
  }
  for (const c of fields) {
    const { path, derived } = c.field;
    if (derived) continue;
    // A leaf of an object rendered inline is read-only with its top-level field.
    const head = path.split(".", 1)[0]!;
    if (
      own.has(head) ||
      (metaFields &&
        (servedReadOnly(metaFields, path) || (head !== path && servedReadOnly(metaFields, head))))
    ) {
      c.field = writtenByForm(c.field, filled)
        ? { ...c.field, servedReadOnly: true }
        : { ...c.field, ...createFieldDef(path, c.field.prop, "none") };
    }
  }
}

/**
 * Whether `/meta` marks `path` read-only: its own entry, or — an object field
 * (`/meta` lists the leaves only) — every leaf under it. Every leaf, not one: a
 * permission layer may mark a single leaf read-only.
 */
function servedReadOnly(
  metaFields: NonNullable<CreateFormDefOptions["metaFields"]>,
  path: string,
): boolean {
  const entry = metaFields[path];
  if (entry) return entry.readOnly === true;
  const prefix = `${path}.`;
  let leaves = 0;
  for (const key in metaFields) {
    if (!key.startsWith(prefix)) continue;
    if (!metaFields[key]?.readOnly) return false;
    leaves++;
  }
  return leaves > 0;
}

/**
 * A server-owned field the form writes all the same: a pick fills it, a
 * `@ui.form.fn.value` computes it, or a `@ui.form.fn.readonly` can make it
 * editable.
 */
function writtenByForm(field: FormFieldDef, filled: Set<string>): boolean {
  return (
    filled.has(field.path) ||
    getFieldMeta(field.prop, UI_FORM_FN_VALUE) !== undefined ||
    getFieldMeta(field.prop, UI_FORM_FN_READONLY) !== undefined
  );
}

/**
 * Scopes a binding's sibling names to the def. Host references
 * (`hostFilter`) and fills (`@ui.valueHelp.fill`) name fields of the interface
 * declaring the bound field; a field the def lists by a dotted path — a field of
 * a namespace object rendered inline, `shipping.city` — has those siblings under
 * the same parent, so they become `shipping.country`. A fill whose field the def
 * does not have (a view or a chain reference without it, a field the served type
 * leaves out), or holds as derived or a navigation, is dropped from the bound
 * field's `valueHelpInfo`. A read-only field is written: the
 * text next to a code that the server computes shows the picked row's.
 */
function keepWritableFills(fields: CollectedField[]): void {
  const byPath = new Map(fields.map((c) => [c.field.path, c.field]));
  for (const { field } of fields) {
    const info = field.valueHelpInfo;
    if (!info?.fill && !info?.hostFilter) continue;
    const parent = parentPrefix(field.path);
    const hostFilter =
      parent && info.hostFilter
        ? info.hostFilter.map((h) => ({ ...h, local: parent + h.local }))
        : info.hostFilter;
    const fill = info.fill
      ?.map((f) => (parent ? { ...f, local: parent + f.local } : f))
      .filter(({ local }) => {
        const sibling = byPath.get(local);
        return !!sibling && !sibling.derived && !isNavRelation(sibling.prop);
      });
    if (!parent && fill?.length === info.fill?.length) continue;
    const { fill: _fill, hostFilter: _hostFilter, ...rest } = info;
    field.valueHelpInfo = {
      ...rest,
      ...(hostFilter && { hostFilter }),
      ...(fill && fill.length > 0 && { fill }),
    };
  }
}

// ── Unified field def creation ───────────────────────────────

/**
 * Creates a FormFieldDef from any ATScript annotated type. `write`: how the
 * server writes it ({@link TWrite}, from `CreateFormDefOptions.mode`).
 *
 * An array, union or tuple reached again at the same path inside its own
 * build (an array item, a union variant or a tuple item of a recursive alias)
 * gets the field def under construction. Every other recursion passes an
 * object def, which `defsInProgress` catches, so the build always ends.
 */
function createFieldDef(path: string, prop: TAtscriptAnnotatedType, write: TWrite): FormFieldDef {
  const kind = prop.type.kind;
  if (kind === "" || kind === "object") return buildFieldDef(path, prop, write);
  const reached = fieldsInProgress.find(
    (e) => e.prop === prop && e.path === path && e.write === write,
  );
  if (reached) return reached.field;
  const building = { prop, path, write, field: {} as FormFieldDef, copies: [] as FormFieldDef[] };
  fieldsInProgress.push(building);
  try {
    const field = Object.assign(building.field, buildFieldDef(path, prop, write));
    for (const copy of building.copies) Object.assign(copy, field, { name: "" });
    return field;
  } finally {
    fieldsInProgress.pop();
  }
}

function buildFieldDef(
  path: string,
  typeProp: TAtscriptAnnotatedType,
  write: TWrite,
): FormFieldDef {
  // The server fills and stamps a property only (`path`): no array element or
  // union member (`T | null`'s column is the property's own, read by `columnHas`).
  // On a create form a field the database fills is optional: a view of the prop.
  const prop =
    write === "create" && path !== "" && !typeProp.optional && isDbDefaulted(typeProp)
      ? (Object.create(typeProp, { optional: { value: true } }) as TAtscriptAnnotatedType)
      : typeProp;
  const kind = prop.type.kind;
  const name = path.slice(path.lastIndexOf(".") + 1);
  const allStatic = !hasComputedAnnotations(prop);
  const uiType = declaredFieldType(prop);
  const pushDown = getFieldMeta(prop, UI_FORM_PUSH_DOWN) !== undefined;
  // Resolved ONCE per field and carried on the def (mirrors `ColumnDef` on the
  // table side). The `ref` chain walk used to run twice — here as a boolean
  // dispatch test, and again in `<AsField>`'s setup for the actual url /
  // targetField — so the renderer now reads `field.valueHelpInfo` instead.
  const valueHelpInfo = extractValueHelp(prop);
  // A server-computed annotation is valid only on a top-level field, so it
  // alone marks the field — no path bookkeeping. A property the form's write
  // may not set is just as server-owned, and so is every field below one.
  const derived =
    write === "none" || isServerComputed(prop) || (path !== "" && unwritable(prop, write));
  const inner: TWrite = derived ? "none" : write;
  // Below a tuple or a union of several types the server neither fills nor stamps.
  const loose: TWrite = derived ? "none" : undefined;
  const base = {
    path,
    prop,
    phantom: false,
    name,
    allStatic,
    pushDown,
    valueHelpInfo,
    // A string per ui's plugin; the app's `AtscriptMetadata` need not declare it.
    component: getFieldMeta(prop, UI_FORM_COMPONENT) as string | undefined,
    ...(derived && { derived: true as const }),
  };
  // Structured kinds (array, object, tuple, multi-variant union) need to
  // keep `type` equal to the kind so the `isArrayField` / `isObjectField`
  // / `isTupleField` / `isUnionField` guards (and the validator / path-
  // provide / item-recursion logic that branches on them) stay honest.
  // The `@ui.form.type` / `@ui.type` override therefore lives on a
  // separate `customType` field — AsField checks it first when resolving
  // the types-map entry and falls back to `type` only when there is no
  // match. Primitives keep the original behaviour (uiType folded into
  // `type` directly) because they have no structural contract to
  // preserve.
  const customType = uiType;

  // Array
  if (kind === "array") {
    const arrayType = prop.type as TAtscriptTypeArray;
    // Multiselect dispatch: keep structural `type: 'array'` so isArrayField
    // and validator/path logic stay honest; route the renderer via
    // customType. Eligibility: explicit @ui.form.type multiselect, OR
    // array carries @ui.form.options / @ui.form.fn.options, OR item is a
    // pure literal union. Free entry (`tags`): explicit @ui.form.type tags,
    // OR an explicit multiselect with nothing to pick from.
    const hasOptions =
      getFieldMeta(prop, UI_FORM_OPTIONS) !== undefined ||
      getFieldMeta(prop, UI_FORM_FN_OPTIONS) !== undefined ||
      isPureLiteralUnion(arrayType.of);
    const isTags = customType === "tags" || (customType === "multiselect" && !hasOptions);
    const isMultiselect = customType === "multiselect" || hasOptions;
    const item = arrayType.of.type;
    // A tag is the stored value as it is: amounts in the smallest unit get their inputs.
    const tagsType = minorAmountOf(prop) ? undefined : "tags";
    return {
      ...base,
      type: "array",
      customType: isTags ? tagsType : isMultiselect ? "multiselect" : customType,
      itemType: arrayType.of,
      itemField: amountsOf(labelledBy(createFieldDef("", arrayType.of, inner), prop), prop),
      uniqueItems: prop.metadata.has(EXPECT_ARRAY_UNIQUE_ITEMS),
      numericItems: item.kind === "" && item.designType === "number",
    } as FormArrayFieldDef;
  }

  // Object
  if (kind === "object") {
    return {
      ...base,
      type: "object",
      customType,
      objectDef: buildFormDef(prop, inner),
    } as FormObjectFieldDef;
  }

  // Union → select (pure literals) or union (multi) or unwrap (single)
  if (kind === "union") {
    if (isPureLiteralUnion(prop)) {
      return { ...base, type: uiType ?? "select" };
    }

    // The server fills and stamps below `T | null`, not below a union of
    // several value types.
    const unionVariants = createUnionVariants(
      prop,
      soleValueMember(prop) === undefined ? loose : inner,
    );
    if (unionVariants.length > 1) {
      return { ...base, type: "union", customType, unionVariants } as FormUnionFieldDef;
    }
    const v = unionVariants[0];
    if (v?.itemField) {
      return {
        ...v.itemField,
        path,
        name,
        allStatic,
        pushDown,
        ...(derived && { derived: true as const }),
      };
    }
    if (v?.def) {
      return {
        ...base,
        type: "object",
        customType,
        objectDef: v.def,
      } as FormObjectFieldDef;
    }
  }

  // Tuple → fixed-length array with typed positions
  if (kind === "tuple") {
    const tupleType = prop.type as TAtscriptTypeComplex;
    return {
      ...base,
      type: "tuple",
      customType,
      itemFields: tupleType.items.map((item, i) => unnamed(createFieldDef(String(i), item, loose))),
    } as FormTupleFieldDef;
  }

  // Primitive / intersection / fallback (a value help: `ref`)
  return {
    ...base,
    type: scalarFieldType(prop, valueHelpInfo !== undefined),
    phantom: kind === "" && prop.type.designType === "phantom",
  };
}

// ── Helpers ─────────────────────────────────────────────────

/** Non-`ui.form.*` keys that still address the object itself. */
const OBJECT_IDENTITY_KEYS = new Set<string>([META_LABEL, META_DESCRIPTION, UI_TYPE]);
/** `ui.form.*` keys that place a field rather than give it an identity. */
const UI_FORM_PLACEMENT_NS = "ui.form.grid.";

/**
 * Whether an object prop renders as a field of its own rather than being
 * flattened into its parent.
 *
 * Any `@ui.form.*` annotation (plus `@meta.label` / `@meta.description` /
 * `@ui.type`) means the author addressed the object itself, so it needs a
 * field to carry that instruction to a renderer — a collapsible section, or
 * whatever `@ui.form.component` / `@ui.form.type` names. An object with none
 * of them is a pure namespace: it is dropped and its children render inline
 * in the parent grid, which keeps DB-flattened structs (`addr.street` stored
 * as `addr__street`) from growing chrome nobody asked for. `@db.*`,
 * `@expect.*` and the rest of `@meta.*` stay out for exactly that reason —
 * they are what such a struct carries.
 *
 * Placement keys (`@ui.form.order`, `@ui.form.grid.*`) are excluded: they
 * position a field among its siblings, and a namespace has no position of its
 * own — its children carry their own.
 *
 * A prefix rule rather than a list because the list was wrong the moment it
 * was written. Matching on `@meta.label` and `@ui.form.component` alone left
 * every other key to be read off a prop that never became a field: a
 * `@meta.description` went missing, a `@ui.form.type` component silently
 * never mounted, `@ui.form.pushDown` never pushed down, and — the one that
 * mattered — `@ui.form.hidden` on a struct left every child on screen.
 */
function isStructuredObject(prop: TAtscriptAnnotatedType): boolean {
  // Typed by the app's `AtscriptMetadata`, which need not declare ui's keys.
  const keys: Iterable<string> = prop.metadata.keys();
  for (const key of keys) {
    if (OBJECT_IDENTITY_KEYS.has(key)) return true;
    if (!key.startsWith(UI_FORM_NS)) continue;
    if (key === UI_FORM_ORDER || key.startsWith(UI_FORM_PLACEMENT_NS)) continue;
    return true;
  }
  return false;
}

/** The top-level `@db.column.version` field of a flattened type, if any. */
export function findVersionColumn(
  flatMap: Map<string, TAtscriptAnnotatedType>,
): string | undefined {
  for (const [path, prop] of flatMap) {
    if (path && !path.includes(".") && prop.metadata.has(DB_COLUMN_VERSION)) return path;
  }
  return undefined;
}

/**
 * An object prop that `flattenAnnotatedType` listed without expanding it: a
 * recursive type reached again. Its children are absent from the flat map.
 */
function isUnexpandedObject(
  path: string,
  prop: TAtscriptAnnotatedType,
  flatMap: Map<string, TAtscriptAnnotatedType>,
): boolean {
  const first = (prop.type as TAtscriptTypeObject).props.keys().next();
  return !first.done && !flatMap.has(`${path}.${first.value}`);
}

/** Resolves the original annotated type from the type hierarchy by path. */
export function resolveOriginalProp(
  type: TAtscriptAnnotatedType<TAtscriptTypeObject>,
  path: string,
): TAtscriptAnnotatedType | undefined {
  const parts = path.split(".");
  let current: TAtscriptTypeObject = type.type;
  for (let i = 0; i < parts.length - 1; i++) {
    const prop = current.props.get(parts[i]!);
    if (!prop || prop.type.kind !== "object") return undefined;
    current = prop.type as TAtscriptTypeObject;
  }
  return current.props.get(parts[parts.length - 1]!);
}

/** Check if a path is a child of any structured prefix (prefixes are pre-suffixed with "."). */
function isChildOfStructured(path: string, prefixes: Set<string>): boolean {
  for (const prefix of prefixes) {
    if (path.startsWith(prefix)) return true;
  }
  return false;
}

/**
 * Builds union variant definitions from a union annotated type.
 * Iterates top-level items directly — one variant per item.
 */
export function buildUnionVariants(typeDef: TAtscriptAnnotatedType): FormUnionVariant[] {
  return createUnionVariants(typeDef, undefined);
}

/**
 * A scalar field inside `outer` (an array item, a union variant) also takes `outer`'s
 * `@ui.literalLabel` labels — `flags: boolean[]`, `active: boolean | null`; so do the fixed
 * values of a union in an array — `(string.day | 'open')[]`.
 */
function labelledBy(field: FormFieldDef, outer: TAtscriptAnnotatedType): FormFieldDef {
  if (!outer.metadata.has(UI_LITERAL_LABEL)) return field;
  // `field.prop` is still unset on a recursive field that is being built (never a scalar)
  if (field.prop?.type.kind === "") {
    field.labelsFrom = outer;
  } else if (field.prop && isUnionField(field)) {
    field.unionVariants.forEach((variant, i) => {
      const label = variant.fixedValue !== undefined && literalLabel(variant.fixedValue, [outer]);
      if (!label) return;
      Object.assign(variant, { label: `${i + 1}. ${label}`, labelText: label });
      delete variant.labelCode;
      variant.itemField!.labelsFrom = outer;
    });
  }
  return field;
}

/**
 * `field`, inside `outer` (an array's items, a union's variants), takes the amounts `outer`
 * declares with its `@db.amount.minor`: `fees: number.int[]`, `total: long | null`.
 */
function amountsOf(field: FormFieldDef, outer: TAtscriptAnnotatedType): FormFieldDef {
  if (!amountOf(outer.metadata)?.minor) return field;
  // The fields of a recursive type are a circle; one that is being built has no `prop` yet.
  const seen = new Set([field]);
  for (const at of seen) {
    if (!at.prop || amountOf(at.prop.metadata)) continue;
    if (isArrayField(at) || isUnionField(at)) {
      for (const child of childFields(at)) if (child.path === "") seen.add(child);
    } else if (isNumberValue(at.prop)) {
      at.amountFrom = outer;
      if (!at.valueHelpInfo && declaredFieldType(at.prop) === undefined) at.type = "decimal";
    }
  }
  return field;
}

function createUnionVariants(typeDef: TAtscriptAnnotatedType, write: TWrite): FormUnionVariant[] {
  const complex = typeDef.type as TAtscriptTypeComplex;
  const items = complex.items ?? [typeDef];
  const variants: FormUnionVariant[] = [];

  for (const item of items) {
    const v = createVariant(item, typeDef, write);
    if (v.itemField) amountsOf(labelledBy(v.itemField, typeDef), typeDef);
    // The union's own constraints apply to its branches, as the validator applies them: an
    // `@expect.array.uniqueItems` nullable array (`T[] | null`) refuses a duplicate too.
    if (
      v.itemField &&
      isArrayField(v.itemField) &&
      typeDef.metadata.has(EXPECT_ARRAY_UNIQUE_ITEMS)
    ) {
      v.itemField.uniqueItems = true;
    }
    if (items.length > 1) {
      v.label = `${String(variants.length + 1)}. ${v.label}`;
    }
    variants.push(v);
  }

  return variants;
}

/** Creates a single union variant from `def`, an item of `union`. */
function createVariant(
  def: TAtscriptAnnotatedType,
  union: TAtscriptAnnotatedType,
  write: TWrite,
): FormUnionVariant {
  const kind = def.type.kind;

  if (kind === "object") {
    const label = getFieldMeta(def, META_LABEL) as string | undefined;
    const hasComponent = getFieldMeta(def, UI_FORM_COMPONENT) !== undefined;
    return {
      ...(label === undefined ? typeLabel("object") : { label, labelText: label }),
      type: def,
      def: buildFormDef(def, write),
      itemField: hasComponent ? createFieldDef("", def, write) : undefined,
    };
  }

  // Primitive (final or phantom)
  if (kind === "") {
    const dt = def.type.designType as string;
    const isDay = dateTypeOfTags(def.type.tags) === "date";
    const fixedValue = fixedValueOf(def);
    return {
      ...((fixedValue !== undefined && fixedLabel(fixedValue, def, union)) ||
        typeLabel(isDay ? "date" : dt === "phantom" ? "item" : dt)),
      type: def,
      itemField: createFieldDef("", def, write),
      designType: dt,
      ...(fixedValue !== undefined && { fixedValue }),
    };
  }

  // Complex types (array, tuple, intersection) — delegate to createFieldDef
  return {
    ...typeLabel(kind),
    type: def,
    itemField: createFieldDef("", def, write),
  };
}

/**
 * The name of a fixed value, an item `def` of `union`: its `@ui.literalLabel` (the union's own
 * first), else the `@meta.label` of its type, else the value, as an option of a dropdown shows it:
 * "Yes" / "No" for `true` / `false`, an amount in the main unit. `undefined` for `''`.
 */
function fixedLabel(
  value: string | number | boolean,
  def: TAtscriptAnnotatedType,
  union: TAtscriptAnnotatedType,
): Pick<FormUnionVariant, "label" | "labelText" | "labelCode"> | undefined {
  const text =
    literalLabel(value, [def, union]) || (getFieldMeta(def, META_LABEL) as string | undefined);
  if (text) return { label: text, labelText: text };
  if (typeof value === "boolean") {
    const labelCode = value ? "UI_YES" : "UI_NO";
    return { label: AS_UI_MESSAGES[labelCode], labelCode };
  }
  const digits = amountInfo(minorAmountOf(def) ?? minorAmountOf(union)).minorDigits;
  const label = (digits !== undefined && toMainUnit(value, digits)) || String(value);
  return label ? { label } : undefined;
}

/**
 * A field whose value the server computes and a write never sets:
 * `@db.column.derived` (a table column derived from a JSON field), `@db.compute`
 * (a computed view column) or `@db.compute.host` (a view field the serving host
 * fills after each read). Each is valid on a top-level field only.
 */
export function isServerComputed(prop: TAtscriptAnnotatedType): boolean {
  const meta = prop.metadata;
  return meta.has(DB_COLUMN_DERIVED) || meta.has(DB_COMPUTE) || meta.has(DB_COMPUTE_HOST);
}

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/**
 * A union variant's name for its type when it has no `@meta.label`: the
 * English text of `UI_FORM_TYPE_*` with that code, worded at render time in
 * the UI locale (a definition is built once, for every locale).
 */
function typeLabel(kind: string): Pick<FormUnionVariant, "label" | "labelCode"> {
  const code = `UI_FORM_TYPE_${kind.toUpperCase()}` as AsUiMessageCode;
  return Object.hasOwn(AS_UI_MESSAGES, code)
    ? { label: AS_UI_MESSAGES[code], labelCode: code }
    : { label: capitalize(kind) };
}
