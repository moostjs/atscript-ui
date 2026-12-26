// ── Cross-surface root (registered by @atscript/ui plugin) ───
export const UI_TYPE = "ui.type" as const;

// ── Form static (registered by @atscript/ui plugin) ──────────
/** The `@ui.form.*` namespace prefix. */
export const UI_FORM_NS = "ui.form." as const;
export const UI_FORM_PLACEHOLDER = "ui.form.placeholder" as const;
export const UI_FORM_HINT = "ui.form.hint" as const;
export const UI_FORM_CLASSES = "ui.form.classes" as const;
export const UI_FORM_STYLES = "ui.form.styles" as const;
export const UI_FORM_AUTOCOMPLETE = "ui.form.autocomplete" as const;
export const UI_FORM_DISABLED = "ui.form.disabled" as const;
export const UI_FORM_OPTIONS = "ui.form.options" as const;
export const UI_FORM_ORDER = "ui.form.order" as const;
export const UI_FORM_TYPE = "ui.form.type" as const;
export const UI_FORM_COMPONENT = "ui.form.component" as const;
export const UI_FORM_HIDDEN = "ui.form.hidden" as const;
export const UI_FORM_PUSH_DOWN = "ui.form.pushDown" as const;
export const UI_FORM_ATTR = "ui.form.attr" as const;
export const UI_FORM_GRID_COL_SPAN = "ui.form.grid.colSpan" as const;
export const UI_FORM_GRID_ROW_SPAN = "ui.form.grid.rowSpan" as const;
export const UI_FORM_SUBMIT_TEXT = "ui.form.submit.text" as const;
export const UI_FORM_SUBMIT_HIDDEN = "ui.form.submit.hidden" as const;
export const UI_FORM_LABEL_SINGULAR = "ui.form.label.singular" as const;
export const UI_FORM_ACTION = "ui.form.action" as const;
export const UI_FORM_PREFIX = "ui.form.prefix" as const;
export const UI_FORM_PREFIX_REF = "ui.form.prefix.ref" as const;
export const UI_FORM_PREFIX_ICON = "ui.form.prefix.icon" as const;
export const UI_FORM_SUFFIX = "ui.form.suffix" as const;
export const UI_FORM_SUFFIX_REF = "ui.form.suffix.ref" as const;
export const UI_FORM_SUFFIX_ICON = "ui.form.suffix.icon" as const;
/** `@ui.form.optionalMode 'business' | 'technical'`. */
export const UI_FORM_OPTIONAL_MODE = "ui.form.optionalMode" as const;
export const UI_ARRAY_ADD_LABEL = "ui.array.add.label" as const;
export const UI_ARRAY_REMOVE_LABEL = "ui.array.remove.label" as const;

// ── Table static (registered by @atscript/ui plugin) ─────────
export const UI_TABLE_WIDTH = "ui.table.width" as const;
/** `@ui.table.fill` — the column takes a wide table's spare width. */
export const UI_TABLE_FILL = "ui.table.fill" as const;
export const UI_TABLE_COMPONENT = "ui.table.component" as const;
export const UI_TABLE_SELECT_WITH = "ui.table.selectWith" as const;
export const UI_TABLE_EXCLUDE = "ui.table.exclude" as const;
export const UI_TABLE_ATTR = "ui.table.attr" as const;
export const UI_TABLE_CLASSES = "ui.table.classes" as const;
export const UI_TABLE_STYLES = "ui.table.styles" as const;
export const UI_TABLE_TYPE = "ui.table.type" as const;
export const UI_TABLE_ORDER = "ui.table.order" as const;
/** `@ui.table.total 'sum' | 'avg' | …` — how a measure is totalled at first. */
export const UI_TABLE_TOTAL = "ui.table.total" as const;
/** `@ui.table.period 'month' | …` — the period a timestamp is grouped by at first. */
export const UI_TABLE_PERIOD = "ui.table.period" as const;

// ── Dictionary annotations (registered by @atscript/ui plugin) ──
export const UI_DICT_LABEL = "ui.dict.label" as const;
export const UI_DICT_DESCR = "ui.dict.descr" as const;
export const UI_DICT_ATTR = "ui.dict.attr" as const;
export const UI_DICT_FILTERABLE = "ui.dict.filterable" as const;
export const UI_DICT_SORTABLE = "ui.dict.sortable" as const;
export const UI_DICT_SEARCHABLE = "ui.dict.searchable" as const;

// ── Value-help bindings (registered by @atscript/ui plugin) ──
export const UI_VALUE_HELP = "ui.valueHelp" as const;
export const UI_VALUE_HELP_DISTINCT = "ui.valueHelp.distinct" as const;
/** `@ui.valueHelp.fill 'local', 'targetField'`. */
export const UI_VALUE_HELP_FILL = "ui.valueHelp.fill" as const;
/** `@ui.valueHelp.column 'field'`. */
export const UI_VALUE_HELP_COLUMN = "ui.valueHelp.column" as const;
/** `@ui.valueHelp.label 'field', 'arrangement'?`. */
export const UI_VALUE_HELP_LABEL = "ui.valueHelp.label" as const;
export const UI_LITERAL_LABEL = "ui.literalLabel" as const;
/** `@ui.valueLabel 'field', 'arrangement'?` — a code shown with its text. */
export const UI_VALUE_LABEL = "ui.valueLabel" as const;

// ── Navigation annotations (registered by @atscript/ui plugin) ──
export const UI_NAV_GROUP = "ui.nav.group" as const;
export const UI_NAV_ORDER = "ui.nav.order" as const;
export const UI_NAV_HIDDEN = "ui.nav.hidden" as const;

// ── DB annotation keys (registered by @atscript/db plugin) ──
export const DB_REL_FK = "db.rel.FK" as const;
export const DB_REL_TO = "db.rel.to" as const;
export const DB_WRITE_ONLY = "db.writeOnly" as const;
export const DB_TABLE = "db.table" as const;
export const DB_VIEW = "db.view" as const;
export const DB_VIEW_FOR = "db.view.for" as const;
export const DB_HTTP_PATH = "db.http.path" as const;
export const DB_JSON = "db.json" as const;
export const DB_ENCRYPTED = "db.encrypted" as const;
export const DB_AMOUNT_CURRENCY = "db.amount.currency" as const;
export const DB_AMOUNT_CURRENCY_REF = "db.amount.currency.ref" as const;
export const DB_UNIT = "db.unit" as const;
export const DB_UNIT_REF = "db.unit.ref" as const;
export const DB_COLUMN_PRECISION = "db.column.precision" as const;
export const DB_COLUMN_VERSION = "db.column.version" as const;
export const DB_COLUMN_VERSION_TOKEN = "db.column.version.token" as const;
export const DB_COLUMN_DERIVED = "db.column.derived" as const;
export const DB_COLUMN_DIMENSION = "db.column.dimension" as const;
export const DB_COLUMN_MEASURE = "db.column.measure" as const;
export const DB_COMPUTE = "db.compute" as const;
export const DB_COMPUTE_HOST = "db.compute.host" as const;

// ── Workflow annotation keys (registered by @atscript/moost-wf plugin) ──
export const WF_ACTION_WITH_DATA = "wf.action.withData" as const;

// ── Meta annotation keys (exist in @atscript/core) ──────────
export const META_LABEL = "meta.label" as const;
export const META_ID = "meta.id" as const;
export const META_DESCRIPTION = "meta.description" as const;
export const META_READONLY = "meta.readonly" as const;
export const META_REQUIRED = "meta.required" as const;
export const META_DEFAULT = "meta.default" as const;
export const META_SENSITIVE = "meta.sensitive" as const;

// ── Expect annotation keys (exist in @atscript/core) ────────
export const EXPECT_MAX_LENGTH = "expect.maxLength" as const;
export const EXPECT_MESSAGE = "expect.message" as const;
export const EXPECT_ARRAY_KEY = "expect.array.key" as const;
export const EXPECT_ARRAY_UNIQUE_ITEMS = "expect.array.uniqueItems" as const;

// ── Form dynamic (registered by @atscript/ui-fns) ───────────
export const UI_FORM_FN_PREFIX = "ui.form.fn." as const;
export const UI_FORM_FN_LABEL = "ui.form.fn.label" as const;
export const UI_FORM_FN_PLACEHOLDER = "ui.form.fn.placeholder" as const;
export const UI_FORM_FN_DESCRIPTION = "ui.form.fn.description" as const;
export const UI_FORM_FN_HINT = "ui.form.fn.hint" as const;
export const UI_FORM_FN_HIDDEN = "ui.form.fn.hidden" as const;
export const UI_FORM_FN_DISABLED = "ui.form.fn.disabled" as const;
export const UI_FORM_FN_READONLY = "ui.form.fn.readonly" as const;
export const UI_FORM_FN_OPTIONS = "ui.form.fn.options" as const;
export const UI_FORM_FN_ATTR = "ui.form.fn.attr" as const;
export const UI_FORM_FN_VALUE = "ui.form.fn.value" as const;
export const UI_FORM_FN_CLASSES = "ui.form.fn.classes" as const;
export const UI_FORM_FN_STYLES = "ui.form.fn.styles" as const;
export const UI_FORM_FN_TITLE = "ui.form.fn.title" as const;
export const UI_FORM_FN_SUBMIT_TEXT = "ui.form.fn.submit.text" as const;
export const UI_FORM_FN_SUBMIT_DISABLED = "ui.form.fn.submit.disabled" as const;
export const UI_FORM_FN_SUBMIT_HIDDEN = "ui.form.fn.submit.hidden" as const;

// ── Table dynamic (registered by @atscript/ui-fns) ──────────
export const UI_TABLE_FN_PREFIX = "ui.table.fn." as const;
export const UI_TABLE_FN_ATTR = "ui.table.fn.attr" as const;
export const UI_TABLE_FN_CLASSES = "ui.table.fn.classes" as const;
export const UI_TABLE_FN_STYLES = "ui.table.fn.styles" as const;

// ── Validation key (registered by @atscript/ui-fns) ──────────
export const UI_FORM_VALIDATE = "ui.form.validate" as const;
