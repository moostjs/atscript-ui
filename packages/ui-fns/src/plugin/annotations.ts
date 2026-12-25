import type { TAnnotationsTree, TMessages } from "@atscript/core";
import { AnnotationSpec } from "@atscript/core";

/**
 * Validates a function string by attempting to compile it with `new Function`.
 * Used by `ui.form.fn.*` / `ui.table.fn.*` and `ui.form.validate` annotation validate hooks.
 */
function validateFnString(
  fnStr: string,
  range: { start: { line: number; character: number }; end: { line: number; character: number } },
): TMessages | undefined {
  try {
    // eslint-disable-next-line no-new-func
    new Function(
      "v",
      "data",
      "context",
      "entry",
      "t",
      `return (${fnStr})(v, data, context, entry, t)`,
    );
  } catch (error) {
    return [
      {
        severity: 1,
        message: `Invalid function string: ${(error as Error).message}`,
        range,
      },
    ];
  }
  return undefined;
}

const FN_MODES = {
  field: {
    nodeType: ["prop", "type"],
    argDoc: "(value, data, context, entry, t) => result",
  },
  top: {
    nodeType: ["interface", "type"],
    argDoc: "(data, context, t) => result",
  },
  both: {
    nodeType: ["prop", "interface", "type"],
    argDoc:
      "(value, data, context, entry, t) => result on fields; " +
      "(data, context, t) => result on the root interface",
  },
} as const;

/**
 * `text`: the fn's result is shown to users (a label, a message) — its string
 * literals are user-facing text a server translates and serves next to the type.
 */
function makeFnAnnotation(
  description: string,
  mode: keyof typeof FN_MODES,
  text?: boolean,
): AnnotationSpec {
  return new AnnotationSpec({
    description,
    nodeType: [...FN_MODES[mode].nodeType],
    argument: {
      name: "fn",
      type: "string",
      description: `JS function string: ${FN_MODES[mode].argDoc}`,
      ...(text ? { userText: "expression" as const } : {}),
    },
    validate: validateFirstArg,
  });
}

/** Shared validate hook: validates the fn string at args[0]. */
function validateFirstArg(
  _token: unknown,
  args: { text: string; range: Parameters<typeof validateFnString>[1] }[],
): TMessages | undefined {
  if (args[0]) {
    return validateFnString(args[0].text, args[0].range);
  }
  return undefined;
}

const fnAnnotation = (description: string, text?: boolean) =>
  makeFnAnnotation(description, "field", text);
const fnTopAnnotation = (description: string, text?: boolean) =>
  makeFnAnnotation(description, "top", text);
const fnBothAnnotation = (description: string, text?: boolean) =>
  makeFnAnnotation(description, "both", text);

const TABLE_ROW_SCOPE_DOC =
  "Called as `(row, ctx, t)`: `row` is the current row's data object, `ctx` carries " +
  "table-level context (minimum keys: `searchTerm`, `filters`, `sorters`, `rowIndex`), `t(text, params?)` " +
  "translates a text. " +
  "Per-row+cell scope only — every expression must be meaningful when applied to a single cell.";

function tableFnAnnotation(description: string): AnnotationSpec {
  return new AnnotationSpec({
    description: `${description}\n\n${TABLE_ROW_SCOPE_DOC}`,
    nodeType: ["prop", "type"],
    argument: {
      name: "fn",
      type: "string",
      description: "JS function string: (row, ctx, t) => result",
    },
    validate: validateFirstArg,
  });
}

const fnAttrSpec = new AnnotationSpec({
  description:
    "Computed custom attribute/prop. Name is the attribute/prop name, fn returns the value.",
  nodeType: ["prop", "type"],
  multiple: true,
  mergeStrategy: "replace",
  argument: [
    {
      name: "name",
      type: "string",
      description: 'Attribute/prop name (e.g., "data-testid", "variant", "size")',
    },
    {
      name: "fn",
      type: "string",
      description: "JS function string: (value, data, context, entry, t) => any",
      userText: "expression",
    },
  ],
  validate(_token, args) {
    if (args[1]) {
      return validateFnString(args[1].text, args[1].range);
    }
    return undefined;
  },
});

const tableFnAttrSpec = new AnnotationSpec({
  description:
    "Per-row computed attribute/prop applied to the rendered `<td>`. Name is the attribute/prop name, fn returns the value.\n\n" +
    TABLE_ROW_SCOPE_DOC,
  nodeType: ["prop", "type"],
  multiple: true,
  mergeStrategy: "replace",
  argument: [
    {
      name: "name",
      type: "string",
      description: 'Attribute/prop name (e.g., "title", "data-row", "aria-label")',
    },
    {
      name: "fn",
      type: "string",
      description: "JS function string: (row, ctx, t) => result",
      userText: "expression",
    },
  ],
  validate(_token, args) {
    if (args[1]) {
      return validateFnString(args[1].text, args[1].range);
    }
    return undefined;
  },
});

/**
 * Annotation specs for dynamic computed annotations and `ui.form.validate`.
 *
 * Registered as atscript annotations via the `uiFnsPlugin()`.
 * Static `@ui.*` annotations and primitives are provided by `@atscript/ui/plugin`.
 */
export const uiFnsAnnotations: TAnnotationsTree = {
  ui: {
    // ── Form-side computed (fn) + custom validation ───────────
    form: {
      validate: new AnnotationSpec({
        description:
          "Custom JS validator function string. Returns true for pass, or an error message string. " +
          "On a field it validates that field. On an interface or object type it is a container-level " +
          "rule: `value` is the whole object. On the form's root interface the error is form-level " +
          "(the `__form` banner); on a nested object prop it is reported at that prop's path. " +
          "Container rules do not stop field-level validation.",
        nodeType: ["prop", "interface", "type"],
        multiple: true,
        mergeStrategy: "append",
        argument: {
          name: "fn",
          type: "string",
          description: "JS function string: (value, data, context, entry, t) => boolean | string",
          userText: "expression",
        },
        validate: validateFirstArg,
      }),

      fn: {
        // Form-level computed
        title: fnTopAnnotation("Computed form title: (data, context) => string", true),
        submit: {
          text: fnTopAnnotation("Computed submit button text: (data, context) => string", true),
          disabled: fnTopAnnotation("Computed submit disabled state: (data, context) => boolean"),
          hidden: fnTopAnnotation(
            "Whether the form has no submit button: (data, context) => boolean. While it has none, " +
              "Enter in an input does not submit it either",
          ),
        },

        // Field-level computed (description also allowed on the root
        // interface, where it is a FORM-level fn `(data, context)` — same
        // contract as `ui.form.fn.title`)
        label: fnAnnotation("Computed label: (value, data, context, entry) => string", true),
        description: fnBothAnnotation(
          "Computed description: (value, data, context, entry) => string on fields; " +
            "(data, context) => string on the root interface",
          true,
        ),
        hint: fnAnnotation("Computed hint: (value, data, context, entry) => string", true),
        placeholder: fnAnnotation(
          "Computed placeholder: (value, data, context, entry) => string",
          true,
        ),
        disabled: fnAnnotation("Computed disabled state: (value, data, context, entry) => boolean"),
        hidden: fnAnnotation("Computed hidden state: (value, data, context, entry) => boolean"),
        readonly: fnAnnotation("Computed readonly state: (value, data, context, entry) => boolean"),
        value: fnAnnotation(
          "Computed value: (value, data, context, entry) => any — the field's default " +
            "(kept in sync while readonly); the text a display-only field (`ui.paragraph`) shows",
          true,
        ),
        classes: fnAnnotation(
          "Computed CSS classes: (value, data, context, entry) => string | Record<string, boolean>",
        ),
        styles: fnAnnotation(
          "Computed inline styles: (value, data, context, entry) => string | Record<string, string>",
        ),
        options: fnAnnotation(
          "Computed select/radio options: (value, data, context, entry) => Array",
          true,
        ),
        attr: fnAttrSpec,
      },
    },

    // ── Table-side computed (fn) annotations — per-row+cell scope only ──
    // No `hidden` / `width` / `type` / `component` / `order` (column-level decisions, not per-row).
    table: {
      fn: {
        attr: tableFnAttrSpec,
        classes: tableFnAnnotation(
          "Per-row computed CSS classes for the cell `<td>`: " +
            "`(row, ctx) => string | Record<string, boolean>`",
        ),
        styles: tableFnAnnotation(
          "Per-row computed inline styles for the cell `<td>`: " +
            "`(row, ctx) => string | Record<string, string>`",
        ),
      },
    },
  },
};
