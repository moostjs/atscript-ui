import type { TAnnotationArgument, TAnnotationsTree } from "@atscript/core";
import { AnnotationSpec } from "@atscript/core";
import {
  isValueHelpTarget,
  validateDistinct,
  literalLabelValues,
  validateFormType,
  validateOptionalMode,
  validateColumn,
  validateFill,
  validatePeriod,
  validateTotal,
  validateValueHelpLabel,
  validateLiteralLabel,
  validateValueHelp,
  validateValueLabel,
  valueHelpScopes,
  valueLabelFields,
} from "./value-help-validation";
import { PERIOD_UNITS, TOTAL_FNS } from "../table/totals";

const BUILTIN_TYPES = [
  "text",
  "password",
  "number",
  "decimal",
  "select",
  "multiselect",
  "tags",
  "textarea",
  "checkbox",
  "radio",
  "date",
  "datetime",
  "time",
  "paragraph",
  "action",
] as const;

/**
 * The optional `arrangement` of `@ui.valueLabel`, `@ui.dict.label` and
 * `@ui.valueHelp.label`: how a code shows with its text.
 */
function arrangementArg(defaultNote: string): TAnnotationArgument {
  return {
    optional: true,
    name: "arrangement",
    type: "string",
    description:
      "How the code and its text are shown: `textKey` — `Berlin (BER)`; `keyText` — " +
      "`BER (Berlin)`; `text` — `Berlin`. An empty text shows the code alone. " +
      defaultNote,
    values: ["textKey", "keyText", "text"],
  };
}

const COL_SPAN_VALUES: string[] = [
  "1",
  "2",
  "3",
  "4",
  "5",
  "6",
  "7",
  "8",
  "9",
  "10",
  "11",
  "12",
  "full",
  "half",
  "third",
];

const ROW_SPAN_VALUES: string[] = ["1", "2", "3", "4", "5", "6"];

/**
 * Static `@ui.*` annotation specs registered by the `@atscript/ui` plugin.
 *
 * Namespace contract (see Decision 1 in design.md):
 * - `ui.<key>`        — explicit cross-surface shared (`type`)
 * - `ui.form.<key>`   — form-only static
 * - `ui.table.<key>`  — table-only static
 * - `ui.dict.<key>`   — value-help annotations
 * - `ui.valueHelp`, `ui.literalLabel` — dictionary binding, union literal labels
 * - `ui.valueLabel` — a code shown with the text of a sibling field
 * - `ui.nav.<key>`    — model-level navigation annotations
 * - `ui.array.<key>`  — array control annotations
 *
 * The dynamic `ui.form.fn.*` / `ui.table.fn.*` and `ui.form.validate` specs
 * are declared by `@atscript/ui-fns`.
 */
export const uiAnnotations: TAnnotationsTree = {
  ui: {
    // ── Cross-surface shared root ─────────────────────────────────

    type: new AnnotationSpec({
      description:
        "Cell + input renderer type override applied to whichever surface lacks its own override " +
        "(`ui.form.type` / `ui.table.type`). Built-in types: " +
        BUILTIN_TYPES.join(", ") +
        ". Consumers may dispatch additional custom types via the renderer registry — the " +
        "argument is intentionally open-ended." +
        "\n\n**Example:**\n" +
        "```atscript\n" +
        '@ui.type "currency"\n' +
        "amount: number\n" +
        "```\n",
      nodeType: ["prop", "type"],
      argument: {
        name: "type",
        type: "string",
        description: "The renderer type used by both form input and table cell unless overridden.",
      },
    }),

    // ── Form-side static annotations ──────────────────────────────

    form: {
      placeholder: new AnnotationSpec({
        description:
          "Defines **placeholder text** for UI input fields." +
          "\n\n**Example:**\n" +
          "```atscript\n" +
          '@ui.form.placeholder "Enter your name"\n' +
          "name: string\n" +
          "```\n",
        nodeType: ["prop", "type"],
        argument: {
          name: "text",
          type: "string",
          description: "The placeholder text to display in UI input fields.",
          userText: true,
        },
      }),

      hint: new AnnotationSpec({
        description:
          "Provides **help text or tooltip** displayed near the field in UI forms." +
          "\n\n**Example:**\n" +
          "```atscript\n" +
          '@ui.form.hint "Must be a valid business email"\n' +
          "email: string.email\n" +
          "```\n",
        nodeType: ["prop", "type"],
        argument: {
          name: "text",
          type: "string",
          description: "Help text or tooltip content.",
          userText: true,
        },
      }),

      classes: new AnnotationSpec({
        description:
          "Adds **CSS class names** to the rendered field. " +
          "Multiple `@ui.form.classes` annotations are appended." +
          "\n\n**Example:**\n" +
          "```atscript\n" +
          '@ui.form.classes "text-bold"\n' +
          '@ui.form.classes "mt-4"\n' +
          "title: string\n" +
          "```\n",
        nodeType: ["prop", "type", "interface"],
        multiple: true,
        mergeStrategy: "append",
        argument: {
          name: "names",
          type: "string",
          description: "One or more CSS class names (space-separated).",
        },
      }),

      styles: new AnnotationSpec({
        description:
          "Adds **inline CSS styles** to the rendered field. " +
          "Multiple `@ui.form.styles` annotations are appended." +
          "\n\n**Example:**\n" +
          "```atscript\n" +
          '@ui.form.styles "color: red"\n' +
          '@ui.form.styles "font-weight: bold"\n' +
          "warning: string\n" +
          "```\n",
        nodeType: ["prop", "type", "interface"],
        multiple: true,
        mergeStrategy: "append",
        argument: {
          name: "css",
          type: "string",
          description: "CSS style declarations (semicolon-separated).",
        },
      }),

      autocomplete: new AnnotationSpec({
        description:
          "Provides an **autocomplete hint** for the rendered input field." +
          "\n\n**Example:**\n" +
          "```atscript\n" +
          '@ui.form.autocomplete "email"\n' +
          "email: string.email\n" +
          "```\n",
        nodeType: ["prop", "type"],
        argument: {
          name: "value",
          type: "string",
          description: "HTML autocomplete attribute value.",
        },
      }),

      disabled: new AnnotationSpec({
        description: "Statically mark this field as disabled in the form.",
        nodeType: ["prop", "type"],
        // Editability is decided per declaring form (same class as
        // @meta.readonly in core) — must not ride across refs.
        passedWhenReferred: false,
      }),

      options: new AnnotationSpec({
        description:
          "Static option for select/radio fields. Repeat for each option. Label is the display text, value is the key (defaults to label).",
        nodeType: ["prop", "type"],
        multiple: true,
        mergeStrategy: "replace",
        argument: [
          {
            name: "label",
            type: "string",
            description: "Display label for the option",
            userText: true,
          },
          {
            name: "value",
            type: "string",
            optional: true,
            description: "Value/key for the option (defaults to label if omitted)",
          },
        ],
        // The label is translated when served: an option without a value gets
        // its label (the source text) as the value here, so the value a form
        // submits never depends on the language.
        modify(_token, args) {
          if (args.length === 1) args.push(args[0]!.clone({}));
        },
      }),

      order: new AnnotationSpec({
        description: "Explicit form-field ordering (lower values render first).",
        nodeType: ["prop", "type"],
        // Ordering is a decision of the declaring form's layout — a field
        // referencing this one must not import its position.
        passedWhenReferred: false,
        argument: {
          name: "order",
          type: "number",
          description: "Numeric order (lower = earlier)",
        },
      }),

      type: new AnnotationSpec({
        description:
          "Form input type override. Wins over the shared `@ui.type` for this prop's form input. " +
          "Built-in types: " +
          BUILTIN_TYPES.join(", ") +
          ". Consumers may register additional types in the form types map; the argument is " +
          "intentionally open-ended.",
        nodeType: ["prop", "type"],
        argument: {
          name: "type",
          type: "string",
          description: "The input type used by `<as-field>` for this prop.",
        },
        validate: validateFormType,
      }),

      component: new AnnotationSpec({
        description: "Named component override for the form-side renderer.",
        nodeType: ["prop", "interface", "type"],
        argument: {
          name: "name",
          type: "string",
          description: "Component name from the form components registry",
        },
      }),

      hidden: new AnnotationSpec({
        description: "Statically hide this field in the form.",
        nodeType: ["prop", "type"],
        // Visibility is decided per declaring form — a referring field must
        // not silently disappear because its target is hidden elsewhere.
        passedWhenReferred: false,
      }),

      optionalMode: new AnnotationSpec({
        description:
          "How the form offers this optional field (`name?: T`), whatever the form's own mode " +
          "(`<AsForm optional-mode>`, `setDefaultOptionalMode`).\n\n" +
          "- `'business'` (the default): a plain input, as for a required field — no unset " +
          '×, no "Not set" placeholder. Left untouched the field stays unset; emptied on an ' +
          "edit form it holds its empty value (`''`, `null` or `false`).\n" +
          "- `'technical'`: the tri-state — \"Not set\" until the user switches the field on, " +
          "an unset × while it holds a value.\n\n" +
          "Optional objects, arrays, tuples and unions always keep their Add / remove controls." +
          "\n\n**Example:**\n" +
          "```atscript\n" +
          "@ui.form.optionalMode 'technical'\n" +
          "discount?: number\n" +
          "```",
        nodeType: ["prop"],
        // An editing choice of the declaring form (like `@ui.form.disabled`).
        passedWhenReferred: false,
        argument: {
          name: "mode",
          type: "string",
          values: ["business", "technical"],
          description:
            "`'business'` — a plain input; `'technical'` — the tri-state with \"Not set\" and an unset ×.",
        },
        validate: validateOptionalMode,
      }),

      attr: new AnnotationSpec({
        description:
          "Custom attribute or component prop applied to the form input. Repeat for each attr. Passed via v-bind.",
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
            name: "value",
            type: "string",
            description: "Static value (string, number, boolean, or undefined)",
          },
        ],
      }),

      grid: {
        colSpan: new AnnotationSpec({
          description:
            "Grid column span for the field in auto-generated forms. " +
            'Accepts numeric strings `"1"` to `"12"` or aliases `"full"` (12), `"half"` (6), `"third"` (4). ' +
            'Optional second argument applies inside narrow containers (≤480px); defaults to `"full"` when omitted.' +
            "\n\n**Example:**\n" +
            "```atscript\n" +
            '@ui.form.grid.colSpan "6", "12"  // half-width desktop, full-width narrow\n' +
            "firstName: string\n" +
            "```\n",
          nodeType: ["prop", "type"],
          argument: [
            {
              name: "desktop",
              type: "string",
              description:
                'Column span for non-narrow containers. "1"-"12", "full", "half", or "third".',
              values: COL_SPAN_VALUES,
            },
            {
              name: "narrow",
              type: "string",
              optional: true,
              description: 'Column span for containers ≤480px wide. Defaults to "full".',
              values: COL_SPAN_VALUES,
            },
          ],
        }),
        rowSpan: new AnnotationSpec({
          description:
            'Grid row span for the field. Accepts numeric strings `"1"` to `"6"`. ' +
            'Optional second argument applies inside narrow containers (≤480px); defaults to `"1"` when omitted.' +
            "\n\n**Example:**\n" +
            "```atscript\n" +
            '@ui.form.grid.rowSpan "2"\n' +
            "bio: string\n" +
            "```\n",
          nodeType: ["prop", "type"],
          argument: [
            {
              name: "desktop",
              type: "string",
              description: 'Row span for non-narrow containers. "1"-"6".',
              values: ROW_SPAN_VALUES,
            },
            {
              name: "narrow",
              type: "string",
              optional: true,
              description: 'Row span for containers ≤480px wide. Defaults to "1".',
              values: ROW_SPAN_VALUES,
            },
          ],
        }),
      },

      submit: {
        text: new AnnotationSpec({
          description: "Static submit button text.",
          nodeType: ["interface", "type"],
          argument: {
            name: "text",
            type: "string",
            description: "Submit button label",
            userText: true,
          },
        }),
        hidden: new AnnotationSpec({
          description:
            "The form has no submit button: what it sends goes with its actions " +
            "(`@ui.form.action`). Enter in an input does not submit it either.",
          nodeType: ["interface", "type"],
        }),
      },

      label: {
        singular: new AnnotationSpec({
          description:
            "Singular label form for an array field. Used by AsArray to render " +
            '"Add <singular>" / "Remove <singular>" / per-item "#N"-suffixed ' +
            "labels. When omitted, the array falls back to `'item'`." +
            "\n\n**Example:**\n" +
            "```atscript\n" +
            "@meta.label 'Phone numbers'\n" +
            "@ui.form.label.singular 'phone number'\n" +
            "phones: string[]\n" +
            "```\n",
          nodeType: ["prop", "type"],
          argument: {
            name: "singular",
            type: "string",
            description: 'Singular label, e.g. "phone number" for a `phones` field.',
            userText: true,
          },
        }),
      },

      pushDown: new AnnotationSpec({
        description:
          "Render this field below the form's submit button instead of above " +
          "it. Pushed-down fields collect into their own grid (same 12-column " +
          "layout, `@ui.form.order`/`@ui.form.grid.*` honoured) that sits under " +
          "the submit action. Typical use: a secondary `ui.action` link such as " +
          '"Already have an account? Sign in" beneath a Sign-up button.' +
          "\n\n**Example:**\n" +
          "```atscript\n" +
          "@ui.form.pushDown\n" +
          "@ui.form.attr 'text', 'Already have an account?'\n" +
          "@ui.form.attr 'align', 'center'\n" +
          "@ui.form.action 'signin', 'Sign in'\n" +
          "signinAction: ui.action\n" +
          "```\n",
        nodeType: ["prop", "type"],
      }),

      action: new AnnotationSpec({
        description: "Form action button for this field.",
        nodeType: ["prop", "type"],
        argument: [
          {
            name: "id",
            type: "string",
            description: "The action name emitted on trigger",
          },
          {
            name: "label",
            type: "string",
            optional: true,
            description: "Display label for the action (falls back to @meta.label)",
            userText: true,
          },
        ],
      }),

      prefix: {
        $self: new AnnotationSpec({
          description:
            "Literal **prefix adornment** rendered before the input value. " +
            "Works on all default inputs (`AsInput`, `AsNumber`, `AsDecimal`). " +
            "When set on a field that also carries `@db.amount.currency*`, the " +
            "explicit prefix wins — currency only contributes a prefix when " +
            "no explicit one is present." +
            "\n\n**Example:**\n" +
            "```atscript\n" +
            '@ui.form.prefix "+1"\n' +
            "phone: string\n" +
            "```\n",
          nodeType: ["prop", "type"],
          argument: {
            name: "value",
            type: "string",
            description: "Literal text to display before the input value.",
            userText: true,
          },
        }),
        ref: new AnnotationSpec({
          description:
            "**Sibling-field reference** for the prefix adornment. The string " +
            "argument is the name of another field on the same parent whose " +
            "value will be displayed as the prefix at runtime. `@ui.form.prefix` " +
            "wins over `@ui.form.prefix.ref` when both are present." +
            "\n\n**Example:**\n" +
            "```atscript\n" +
            "countryCode: string\n" +
            '@ui.form.prefix.ref "countryCode"\n' +
            "phone: string\n" +
            "```\n",
          nodeType: ["prop", "type"],
          // Binds to a sibling by name in the DECLARING interface — a
          // referring field's host may not have that sibling, so the binding
          // must not travel.
          passedWhenReferred: false,
          argument: {
            name: "field",
            type: "string",
            description: "Name of a sibling field whose value drives the prefix.",
          },
        }),
        icon: new AnnotationSpec({
          description:
            "**Icon adornment** rendered to the left of the input (further out than `@ui.form.prefix` text). The argument is a CSS class that paints the glyph — typically a UnoCSS preset-icons utility like `i-mdi-mail` or a custom registry alias. The consumer is responsible for ensuring the class is reachable (safelist / preset / shortcut). Combined order: `[prefix-icon][prefix-text][input]`." +
            "\n\n**Example:**\n" +
            "```atscript\n" +
            '@ui.form.prefix.icon "i-mdi-mail"\n' +
            "email: string.email\n" +
            "```\n",
          nodeType: ["prop", "type"],
          argument: {
            name: "class",
            type: "string",
            description:
              "CSS class painting the icon glyph. Consumer manages safelist / preset coverage.",
          },
        }),
      },

      suffix: {
        $self: new AnnotationSpec({
          description:
            "Literal **suffix adornment** rendered after the input value. " +
            "Works on all default inputs. When set on a field that also " +
            "carries `@db.unit*`, the explicit suffix wins — unit code only " +
            "contributes a suffix when no explicit one is present." +
            "\n\n**Example:**\n" +
            "```atscript\n" +
            '@ui.form.suffix "/hr"\n' +
            "rate: number\n" +
            "```\n",
          nodeType: ["prop", "type"],
          argument: {
            name: "value",
            type: "string",
            description: "Literal text to display after the input value.",
            userText: true,
          },
        }),
        ref: new AnnotationSpec({
          description:
            "**Sibling-field reference** for the suffix adornment. The string " +
            "argument is the name of another field on the same parent whose " +
            "value will be displayed as the suffix at runtime. `@ui.form.suffix` " +
            "wins over `@ui.form.suffix.ref` when both are present." +
            "\n\n**Example:**\n" +
            "```atscript\n" +
            "unit: 'kg' | 'lb'\n" +
            '@ui.form.suffix.ref "unit"\n' +
            "weight: number\n" +
            "```\n",
          nodeType: ["prop", "type"],
          // Binds to a sibling by name in the DECLARING interface — a
          // referring field's host may not have that sibling, so the binding
          // must not travel.
          passedWhenReferred: false,
          argument: {
            name: "field",
            type: "string",
            description: "Name of a sibling field whose value drives the suffix.",
          },
        }),
        icon: new AnnotationSpec({
          description:
            "**Icon adornment** rendered to the right of the input (further out than `@ui.form.suffix` text). The argument is a CSS class that paints the glyph — typically a UnoCSS preset-icons utility like `i-mdi-mail` or a custom registry alias. The consumer is responsible for ensuring the class is reachable (safelist / preset / shortcut). Combined order: `[input][suffix-text][suffix-icon]`." +
            "\n\n**Example:**\n" +
            "```atscript\n" +
            '@ui.form.suffix.icon "i-mdi-check"\n' +
            "code: string\n" +
            "```\n",
          nodeType: ["prop", "type"],
          argument: {
            name: "class",
            type: "string",
            description:
              "CSS class painting the icon glyph. Consumer manages safelist / preset coverage.",
          },
        }),
      },
    },

    // ── Table-side static annotations ─────────────────────────────

    table: {
      width: new AnnotationSpec({
        description:
          "Sets the **default column width** for this field when rendered in a table. " +
          "Accepts any CSS width string (e.g. `120px`, `12em`, `20ch`). The user can " +
          "still resize the column manually; double-click on the resize handle " +
          "auto-fits to content; the column-menu Reset entry returns to this value." +
          "\n\n**Example:**\n" +
          "```atscript\n" +
          '@ui.table.width "240px"\n' +
          "description: string\n" +
          "```\n",
        nodeType: ["prop", "type"],
        argument: {
          name: "width",
          type: "string",
          description: "CSS width for the column (e.g. '120px', '15em', '20ch').",
        },
      }),

      fill: new AnnotationSpec({
        description:
          "Makes this column **take the spare width** of a table wider than its columns, " +
          "in place of the empty filler column after the last one. Its width " +
          "(`@ui.table.width` or the computed default) is its minimum; every other column " +
          "keeps its own width, and on a narrow container the table scrolls sideways " +
          "instead of squeezing the columns. Dragging the fill column wider raises its " +
          "minimum. When several visible columns carry " +
          "it, the first one in display order fills." +
          "\n\n**Example:**\n" +
          "```atscript\n" +
          "@ui.table.fill\n" +
          '@ui.table.width "28ch"\n' +
          "description: string\n" +
          "```\n",
        nodeType: ["prop"],
        // Which column fills is a layout decision of the declaring interface's
        // table — a referring field must not take over another table's spare width.
        passedWhenReferred: false,
      }),

      component: new AnnotationSpec({
        description: "Named component override for the table-cell renderer.",
        nodeType: ["prop", "interface", "type"],
        argument: {
          name: "name",
          type: "string",
          description: "Component name from the table components registry",
        },
      }),

      exclude: new AnnotationSpec({
        description:
          "Completely removes this field from the table — not displayable, filterable, or sortable, and not shown in the config dialog. The field stays in the type and remains a valid `@ui.table.selectWith` target so its data can still be fetched for custom cells.",
        nodeType: ["prop", "type"],
        // Exclusion is a decision of the declaring interface's table — a
        // referring field must not vanish from its own table.
        passedWhenReferred: false,
      }),

      attr: new AnnotationSpec({
        description:
          "Custom attribute or component prop applied to the rendered `<td>`. Repeat for each attr. Passed via v-bind.",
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
            name: "value",
            type: "string",
            description: "Static value applied to the cell.",
          },
        ],
      }),

      classes: new AnnotationSpec({
        description:
          "CSS classes applied to the rendered `<td>` for this column's cells. " +
          "Multiple `@ui.table.classes` annotations are appended." +
          "\n\n**Example:**\n" +
          "```atscript\n" +
          '@ui.table.classes "font-bold"\n' +
          '@ui.table.classes "text-right"\n' +
          "amount: number\n" +
          "```\n",
        nodeType: ["prop", "type", "interface"],
        multiple: true,
        mergeStrategy: "append",
        argument: {
          name: "names",
          type: "string",
          description: "One or more CSS class names (space-separated).",
        },
      }),

      selectWith: new AnnotationSpec({
        description:
          "Extra sibling leaf field paths to include in the table `$select` whenever this " +
          "column is displayed. These fields are fetched but never rendered as their own " +
          "columns — use them to back a custom cell renderer or formatter. " +
          "Multiple `@ui.table.selectWith` annotations are appended. " +
          "Names siblings of the DECLARING interface, so it never travels across refs." +
          "\n\n**Example:**\n" +
          "```atscript\n" +
          '@ui.table.selectWith "firstName"\n' +
          '@ui.table.selectWith "lastName"\n' +
          "fullName: string\n" +
          "```\n",
        nodeType: ["prop", "type", "interface"],
        multiple: true,
        mergeStrategy: "append",
        argument: {
          name: "path",
          type: "string",
          description: "Sibling leaf field path to fetch alongside this column.",
        },
        // Binds to siblings by path in the DECLARING interface — a referring
        // field's host may not have those siblings, so the binding must not
        // travel.
        passedWhenReferred: false,
      }),

      styles: new AnnotationSpec({
        description:
          "Inline CSS styles applied to the rendered `<td>` for this column's cells. " +
          "Multiple `@ui.table.styles` annotations are appended." +
          "\n\n**Example:**\n" +
          "```atscript\n" +
          '@ui.table.styles "padding-left: 12px"\n' +
          "description: string\n" +
          "```\n",
        nodeType: ["prop", "type", "interface"],
        multiple: true,
        mergeStrategy: "append",
        argument: {
          name: "css",
          type: "string",
          description: "CSS style declarations (semicolon-separated).",
        },
      }),

      type: new AnnotationSpec({
        description:
          "Cell renderer type override. Wins over the shared `@ui.type` for this prop's table cell. " +
          "Built-in types: " +
          BUILTIN_TYPES.join(", ") +
          ". Consumers may register additional types in the table types map; the argument is " +
          "intentionally open-ended.",
        nodeType: ["prop", "type"],
        argument: {
          name: "type",
          type: "string",
          description: "The cell renderer type dispatched via the table types map.",
        },
      }),

      order: new AnnotationSpec({
        description:
          "Initial column ordering — lower values appear first; user-driven runtime reorder still mutates table state's `columnNames`.",
        nodeType: ["prop", "type"],
        // Ordering is a decision of the declaring interface's table — a field
        // referencing this one must not import its position.
        passedWhenReferred: false,
        argument: {
          name: "order",
          type: "number",
          description: "Numeric order (lower = earlier)",
        },
      }),

      total: new AnnotationSpec({
        description:
          "How a table with totals **totals this field at first**. The field is a measure " +
          "(`@db.column.measure`); `countDistinct` also takes a dimension. Without the " +
          "annotation a measure is summed." +
          "\n\n**Example:**\n" +
          "```atscript\n" +
          "@db.column.measure\n" +
          "@ui.table.total 'avg'\n" +
          "price: number\n" +
          "```\n",
        nodeType: ["prop"],
        // Goes with the mark of the declaring table, which does not travel either.
        passedWhenReferred: false,
        argument: {
          name: "fn",
          type: "string",
          values: [...TOTAL_FNS],
          description:
            "`sum` and `avg` (numbers only), `min`, `max`, `count` (rows with a value), " +
            "`countDistinct` (different values).",
        },
        validate: validateTotal,
      }),

      period: new AnnotationSpec({
        description:
          "The calendar period a table with totals **groups this timestamp by at first**. The " +
          "field is a `number.timestamp` and a dimension (`@db.column.dimension`). Without the " +
          "annotation it is grouped by month." +
          "\n\n**Example:**\n" +
          "```atscript\n" +
          "@db.column.dimension\n" +
          "@ui.table.period 'quarter'\n" +
          "soldAt: number.timestamp\n" +
          "```\n",
        nodeType: ["prop"],
        // Goes with the mark of the declaring table, which does not travel either.
        passedWhenReferred: false,
        argument: {
          name: "unit",
          type: "string",
          values: [...PERIOD_UNITS],
          description: "The length of a period, from `hour` to `year`.",
        },
        validate: validatePeriod,
      }),
    },

    // ── Value-help bindings ───────────────────────

    valueHelp: {
      $self: new AnnotationSpec({
        description:
          "Binds this field to a value-help dictionary **without a foreign key** — no constraint, " +
          "no query semantics, presentation only. Filter pickers (table filter dialog / inline field) " +
          "and form reference pickers search the target's controller and commit the target's " +
          "`field`. The binding wins over a `@db.rel.FK` on the field or its chain, and travels " +
          "through chain refs and `extends`. The optional `filter` is a scope AND'd into every " +
          "picker query; fields it pins with `=` are hidden from the picker columns. In a form, " +
          "`targetField = Host.field` (`Host`: the interface declaring this field) narrows the " +
          "picker by the value of another field of the form; while that field is empty the " +
          "condition is left out. Table filters ignore such conditions." +
          "\n\n**Example:**\n" +
          "```atscript\n" +
          "@ui.valueHelp AttributeValue, 'value', `attribute = 'color'`\n" +
          "color: Ticket.color\n" +
          "\n" +
          "@ui.valueHelp City, 'id', `country = Customer.country and active = true`\n" +
          "city?: string\n" +
          "```\n",
        nodeType: ["prop", "type"],
        multiple: false,
        argument: [
          {
            name: "target",
            type: "ref",
            description:
              "The dictionary interface (served by a controller exposing `@db.http.path`). Not a `@db.alias`.",
            refFilter: isValueHelpTarget,
          },
          {
            name: "field",
            type: "string",
            description:
              "Top-level scalar field of the target whose value this field stores. Same type as this field.",
            fieldScope: valueHelpScopes.field,
          },
          {
            optional: true,
            name: "filter",
            type: "query",
            description:
              "Scope on the target (`attribute = 'color' and active = true`): comparisons of the " +
              "target's fields with literal values, and — top-level `and` conditions only — " +
              "`targetField = Host.field`, which narrows the picker of a form by the value of " +
              "another field of the host interface (left out while that field is empty).",
            fieldScope: valueHelpScopes.filter,
          },
        ],
        validate: validateValueHelp,
      }),
      fill: new AnnotationSpec({
        description:
          "A pick also fills another field of the form: writes the picked row's `targetField` " +
          "into the sibling `local`, as an edit would. Repeat per field. Applies to the field's " +
          "own binding (`@ui.valueHelp`, else `@db.rel.FK`) in forms only; a derived or " +
          "navigation sibling is skipped, a read-only one is written (the text next to a " +
          "code). The clear button clears a filled field again " +
          "while it still holds what the last pick wrote. Not passed through references." +
          "\n\n**Example:**\n" +
          "```atscript\n" +
          "@ui.valueHelp City, 'id'\n" +
          "@ui.valueHelp.fill 'cityName', 'name'\n" +
          "city?: string\n" +
          "cityName?: string\n" +
          "```\n",
        nodeType: ["prop"],
        multiple: true,
        mergeStrategy: "replace",
        // Names siblings of the DECLARING interface: a referring field's host
        // may not have them, so the fills must not travel.
        passedWhenReferred: false,
        argument: [
          {
            name: "local",
            type: "string",
            description:
              "A top-level scalar field of this interface that the pick writes — not this field.",
            fieldScope: valueHelpScopes.hostField,
          },
          {
            name: "targetField",
            type: "string",
            description:
              "A top-level scalar field of the dictionary whose value is written; same type as `local`.",
            fieldScope: valueHelpScopes.bindingField,
          },
        ],
        validate: validateFill,
      }),
      column: new AnnotationSpec({
        description:
          "A column of this binding's picker dialogs: they show exactly these dictionary " +
          "fields, in order, instead of the dictionary's key / label / description view. " +
          "Repeat per column. The combobox and the dropdown keep key, label and description; " +
          "the combobox also shows, next to each key, the values of the key members listed " +
          "here. A composite-key member listed here tells rows holding the same value apart, " +
          "so the compiler does not warn that values may repeat (every other key member " +
          "listed or pinned; not on a select / radio)." +
          "\n\n**Example:**\n" +
          "```atscript\n" +
          "@ui.valueHelp City, 'id'\n" +
          "@ui.valueHelp.column 'id'\n" +
          "@ui.valueHelp.column 'name'\n" +
          "@ui.valueHelp.column 'region'\n" +
          "city?: string\n" +
          "```\n",
        nodeType: ["prop"],
        multiple: true,
        mergeStrategy: "replace",
        argument: {
          name: "field",
          type: "string",
          description: "A top-level scalar field of the dictionary shown as a column.",
          fieldScope: valueHelpScopes.bindingField,
        },
        validate: validateColumn,
      }),
      label: new AnnotationSpec({
        description:
          "The text of this binding's codes: a string field of the dictionary, instead of " +
          "its `@ui.dict.label`. A code shows with the text of its dictionary row in table " +
          "cells, export, filter chips, read-only form fields and the reference field while it " +
          "is not focused; the pickers show it as each row's text. Sorting and filtering stay " +
          "on the code. An `@ui.valueLabel` of the field wins where the row holds its text." +
          "\n\n**Example:**\n" +
          "```atscript\n" +
          "@db.rel.FK\n" +
          "@ui.valueHelp.label 'fullName', 'text'\n" +
          "assigneeId?: User.id\n" +
          "```\n",
        nodeType: ["prop"],
        argument: [
          {
            name: "field",
            type: "string",
            description: "A string field of the dictionary holding the text of the codes.",
            fieldScope: valueHelpScopes.bindingField,
          },
          arrangementArg("Default: the dictionary's (`@ui.dict.label`), else `textKey`."),
        ],
        validate: validateValueHelpLabel,
      }),
      distinct: new AnnotationSpec({
        description:
          "Offers a **distinct-values picker** for this column in table filters: the values already " +
          "stored, read from the table's own controller via `$groupBy`. Shown only when the server " +
          "reports the field filterable and groupable, and the field has no dictionary binding, FK " +
          "help or literal options. Not offered in forms." +
          "\n\n**Example:**\n" +
          "```atscript\n" +
          "@ui.valueHelp.distinct\n" +
          "city?: string\n" +
          "```\n",
        nodeType: ["prop", "type"],
        validate: validateDistinct,
      }),
    },

    literalLabel: new AnnotationSpec({
      description:
        "Display label for one literal of a union (`'open' | 'closed'`) or one value of a " +
        "boolean (`'true'` / `'false'`). Repeat per literal; unlabelled literals keep their raw " +
        "text, unlabelled booleans read Yes / No. Used by form selects/radios, read-only form " +
        "fields, table cells, enum filter options, filter chips and export; for a literal beside " +
        "other types (`string.day | 'not_yet'`) by the form's choice of variants. A third argument " +
        "explains the value in one sentence, which a radio shows below the label. A prop's labels " +
        "are added to the referenced type's (`append` merge: the type's other labels stay); for the " +
        "same literal the prop's label wins, and the type's description stays unless the prop gives " +
        "one (`''` for none)." +
        "\n\n**Example:**\n" +
        "```atscript\n" +
        "@ui.literalLabel 'in_progress', 'In progress'\n" +
        "export type Status = 'open' | 'in_progress'\n" +
        "\n" +
        "@ui.literalLabel 'true', 'Active'\n" +
        "@ui.literalLabel 'false', 'Inactive'\n" +
        "active: boolean\n" +
        "\n" +
        "@ui.form.type 'radio'\n" +
        "@ui.literalLabel 'invoice', 'Invoice', 'Still to be paid.'\n" +
        "@ui.literalLabel 'receipt', 'Receipt', 'Already paid, for example in a shop.'\n" +
        "kind: 'invoice' | 'receipt'\n" +
        "```\n",
      nodeType: ["prop", "type"],
      multiple: true,
      mergeStrategy: "append",
      argument: [
        {
          name: "value",
          type: "string",
          description:
            "The literal as text (`'2'` for the number literal `2`; `'true'` / `'false'` on a boolean).",
          valueScope: literalLabelValues,
        },
        { name: "label", type: "string", description: "Display label.", userText: true },
        {
          name: "description",
          type: "string",
          optional: true,
          description: "One sentence that explains the value, shown below the label of a radio.",
          userText: true,
        },
      ],
      validate: validateLiteralLabel,
    }),

    valueLabel: new AnnotationSpec({
      description:
        "Shows this field's value — a code — together with its text, read from a string field " +
        "of the same interface: in table cells, export, read-only form fields and the " +
        "reference field while it is not focused. Wins over a dictionary label " +
        "(`@ui.dict.label`, `@ui.valueHelp.label`) wherever the row is at hand; filter chips " +
        "show the dictionary's. Sorting and filtering stay on the code. On a field with a " +
        "value-help binding, let the pick fill the text (`@ui.valueHelp.fill`), or it goes " +
        "stale after a pick. Not passed through references." +
        "\n\n**Example:**\n" +
        "```atscript\n" +
        "@ui.valueHelp City, 'code'\n" +
        "@ui.valueHelp.fill 'cityName', 'name'\n" +
        "@ui.valueLabel 'cityName'\n" +
        "city?: string\n" +
        "cityName?: string\n" +
        "```\n",
      nodeType: ["prop"],
      // Names a sibling of the DECLARING interface: a referring field's host
      // may not have it, so the label must not travel.
      passedWhenReferred: false,
      argument: [
        {
          name: "field",
          type: "string",
          description:
            "A string field of this interface holding the text of this field's value — not this field.",
          valueScope: valueLabelFields,
        },
        arrangementArg("Default: `textKey`."),
      ],
      validate: validateValueLabel,
    }),

    // ── Dictionary annotations (value-help display + capabilities) ──
    //
    // `ui.dict.filterable` / `ui.dict.sortable` / `ui.dict.searchable` are
    // read **server-side** by moost-db's `AsValueHelpController` and emitted
    // into the `/meta` payload as `meta.fields[name].filterable/sortable` and
    // `meta.searchable` (+ the `searchable` field list). The picker UI gates
    // on those flags via the resolved TableDef — no additional client-side
    // wiring of these annotations is required for server-backed dicts.
    // (Same pattern: `AsDbReadableController` emits `meta.fields[*]` from
    // `db.table.filterable/sortable` + `db.column.filterable/sortable`.)
    // All `ui.dict.*` specs describe the role a field plays when its DECLARING
    // interface serves as a value-help dictionary — a field referencing a dict
    // field (e.g. an FK) must not inherit those roles into its own host, hence
    // passedWhenReferred: false throughout.
    dict: {
      label: new AnnotationSpec({
        description:
          "The label of this dictionary's records: every code bound to it (`@db.rel.FK` or " +
          "`@ui.valueHelp`) shows with this field's text — in table cells, export, filter " +
          "chips, read-only form fields and the reference field while it is not focused — " +
          "and the pickers show it as each row's text; a table of these records names a row " +
          "an action runs on by it in the action dialog. A binding may name another field " +
          "(`@ui.valueHelp.label`). Without it, codes show alone." +
          "\n\n**Example:**\n" +
          "```atscript\n" +
          "@ui.dict.label 'keyText'\n" +
          "name: string\n" +
          "```\n",
        nodeType: ["prop"],
        passedWhenReferred: false,
        argument: arrangementArg("Default: `textKey`."),
      }),
      descr: new AnnotationSpec({
        description: "Marks this field as the secondary description in value-help display",
        nodeType: ["prop"],
        passedWhenReferred: false,
      }),
      attr: new AnnotationSpec({
        description: "Marks this field as an additional attribute column in table-mode value help",
        nodeType: ["prop"],
        multiple: true,
        mergeStrategy: "append",
        passedWhenReferred: false,
      }),
      filterable: new AnnotationSpec({
        description:
          "Marks this field as filterable in the value-help picker UI. Surfaced via `meta.fields[name].filterable` on value-help `/meta` responses.",
        nodeType: ["prop"],
        passedWhenReferred: false,
      }),
      sortable: new AnnotationSpec({
        description:
          "Marks this field as sortable in the value-help picker UI. Surfaced via `meta.fields[name].sortable` on value-help `/meta` responses.",
        nodeType: ["prop"],
        passedWhenReferred: false,
      }),
      searchable: new AnnotationSpec({
        description:
          "Marks a prop as participating in `$search`, or — on an interface — marks every `string` prop on the target as searchable. Surfaced via `meta.searchable` on value-help `/meta` responses.",
        nodeType: ["prop", "interface"],
        passedWhenReferred: false,
      }),
    },

    // ── Navigation annotations (model-level, read by buildModelRoutes) ──
    //
    // All `ui.nav.*` specs describe how the DECLARING model appears in
    // app navigation generated from model metadata — a field referencing
    // the model must not import its nav placement, hence
    // passedWhenReferred: false throughout.
    nav: {
      group: new AnnotationSpec({
        description:
          "Navigation section this model belongs to when the app generates navigation from model " +
          "metadata (`buildModelRoutes`). Models sharing a group value are meant to render under " +
          "one nav section — grouping itself is left to the consumer." +
          "\n\n**Example:**\n" +
          "```atscript\n" +
          "@db.table 'orders'\n" +
          "@ui.nav.group 'Sales'\n" +
          "export interface Order {\n" +
          "```\n",
        nodeType: ["interface", "type"],
        passedWhenReferred: false,
        argument: {
          name: "group",
          type: "string",
          description: "Nav section name shared by related models.",
          userText: true,
        },
      }),

      order: new AnnotationSpec({
        description:
          "Position of this model in generated navigation — lower values appear first; models " +
          "without an order sort last (in input order)." +
          "\n\n**Example:**\n" +
          "```atscript\n" +
          "@db.table 'orders'\n" +
          "@ui.nav.order 1\n" +
          "export interface Order {\n" +
          "```\n",
        nodeType: ["interface", "type"],
        passedWhenReferred: false,
        argument: {
          name: "order",
          type: "number",
          description: "Numeric order (lower = earlier)",
        },
      }),

      hidden: new AnnotationSpec({
        description:
          "Opts this model out of generated navigation (e.g. API-only models). " +
          "`buildModelRoutes` still returns the route flagged `hidden: true` — filtering is the " +
          "consumer's decision." +
          "\n\n**Example:**\n" +
          "```atscript\n" +
          "@db.table 'audit_log'\n" +
          "@ui.nav.hidden\n" +
          "export interface AuditLog {\n" +
          "```\n",
        nodeType: ["interface", "type"],
        passedWhenReferred: false,
      }),
    },

    // ── Array annotations ─────────────────────────────────────────

    array: {
      add: {
        label: new AnnotationSpec({
          description:
            "Text of the button that adds an item to the array. Default: `Add <singular>`, " +
            "with the name of `@ui.form.label.singular`." +
            "\n\n**Example:**\n" +
            "```atscript\n" +
            "@ui.array.add.label 'New phone'\n" +
            "phones: string[]\n" +
            "```\n",
          nodeType: ["prop"],
          argument: {
            name: "label",
            type: "string",
            description: "Button label text",
            userText: true,
          },
        }),
      },
      remove: {
        label: new AnnotationSpec({
          description:
            "Name of the button that removes an item of the array: its tooltip, and what a " +
            "screen reader says. Default: `Remove`." +
            "\n\n**Example:**\n" +
            "```atscript\n" +
            "@ui.array.remove.label 'Remove phone'\n" +
            "phones: string[]\n" +
            "```\n",
          nodeType: ["prop"],
          argument: {
            name: "label",
            type: "string",
            description: "Button label text",
            userText: true,
          },
        }),
      },
    },
  },
};
