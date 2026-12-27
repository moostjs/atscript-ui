import { getNumberFormat, stableValueKey, str, toDate, type ColumnDef } from "@atscript/ui";
import {
  exportReader,
  exportValuesOf,
  getCellValue,
  measureRefs,
  toCsv,
  totalKey,
  type CellTextOptions,
  type ExportValue,
  type GroupingTotal,
  type TotalEntry,
  type TotalsGroup,
  type XlsxCell,
} from "@atscript/ui-table";
import { numberCell } from "@atscript/ui-table/typed-sheet";
import { computed, ref, shallowRef, type ComputedRef, type Ref, type Unit } from "../reactivity";
import type { ExportButton, ExportButtonRun } from "./export-button";
import { askedColumns, formatterOf } from "./export-columns";
import { createFilterLines, createSheets, filterHeader, isWithoutTotals } from "./export-sheets";
import { requestShareOf } from "./grouping/request-share";
import { FN_TEXTS } from "./grouping/texts";
import { exportFileName, MAX_SHEET_ROWS, scalarOf, type ExportSettings } from "./table-export";
import type { ReactiveTableState } from "./types";

type Row = Record<string, unknown>;

/** How a name or a choice is written: `ExportValue`, or its text and its key in two columns. */
export type ExportWay = ExportValue | "both";

/** One of a few to choose from. */
export interface ExportOption<V extends string = string> {
  value: V;
  text: string;
}

export interface ExportDialogColumn {
  path: string;
  label: string;
  /** It will be in the file. */
  isOn: boolean;
  way: ExportWay;
  /** Empty for a column that can be written in one way alone. */
  ways: readonly ExportOption<ExportWay>[];
}

export interface ExportPreviewCell {
  text: string;
  /** It stands at the right, like the numbers and dates of Excel. */
  isNumber: boolean;
}

/** What a sheet begins with. */
export interface ExportPreviewSheet {
  key: "rows" | "groups" | "filters";
  label: string;
  /** Of its columns: A, B, C. */
  letters: string[];
  /** Its first lines, those with a number: 1, 2, 3. The first one is the header. */
  lines: ExportPreviewCell[][];
  /** The first line is no header: each line has a name and a value. */
  isList: boolean;
  /** "and 1,281 more rows"; empty where there are none. */
  more: string;
  /** The totals behind them. "Sum EUR": the number is not known yet. */
  totals: ExportPreviewCell[][];
}

/** What a user may set, each by itself. */
export interface ExportDialogChange {
  format?: "csv" | "xlsx";
  content?: "rows" | "groups" | "both";
  names?: ExportWay;
  totals?: boolean;
  filters?: boolean;
}

export interface ExportDialogOptions {
  /** What the user has chosen before, as the app has kept it; without it that of this tab. */
  choice?: () => ExportSettings | undefined;
  /** The user has exported with this choice; `undefined`: wants the defaults of the app again. */
  onChoice?: (choice: ExportSettings | undefined) => void;
}

/**
 * The settings of one export and what the file would start with. Made each time the dialog opens;
 * asks the server for nothing.
 */
export interface ExportDialog extends Unit {
  /** "1,284 rows", "The groups of 1,284 rows" */
  count: ComputedRef<string>;
  /** The filters of the table in words: `Ordered: this year`. */
  scope: ComputedRef<string[]>;
  /** Why it cannot be exported like this; empty: it can. */
  warning: ComputedRef<string>;
  /** That it takes long; else empty. */
  hint: ComputedRef<string>;
  /** The settings are those from last time, and others than those of the app. */
  isFromLastTime: ComputedRef<boolean>;
  format: ComputedRef<"csv" | "xlsx">;
  formats: ComputedRef<readonly ExportOption<"csv" | "xlsx">[]>;
  /** What will be in the file: with CSV the rows alone. */
  content: ComputedRef<"rows" | "groups" | "both">;
  /** Empty for a table without groups. */
  contents: ComputedRef<readonly ExportOption<"rows" | "groups" | "both">[]>;
  /** How all names are written; `undefined`: they differ. */
  names: ComputedRef<ExportWay | undefined>;
  /** Empty without a name in the file. */
  ways: ComputedRef<readonly ExportOption<ExportWay>[]>;
  totals: ComputedRef<boolean>;
  /** Totals can be chosen: the server has some for these columns. */
  hasTotals: ComputedRef<boolean>;
  /** Why neither groups nor totals are in the file now, in words; empty: they can be. */
  totalsNote: ComputedRef<string>;
  filters: ComputedRef<boolean>;
  /** Empty when the groups alone are exported. */
  columns: ComputedRef<ExportDialogColumn[]>;
  /** "all 6 of the table", "4 of 6" */
  columnsText: ComputedRef<string>;
  fileName: ComputedRef<string>;
  /** The sheets of an Excel file; empty for CSV. */
  sheets: ComputedRef<ExportPreviewSheet[]>;
  /** The key of the sheet that is shown. */
  sheet: Ref<ExportPreviewSheet["key"]>;
  /** The first lines of a CSV file, and what follows them. */
  csv: ComputedRef<{ text: string; more: string } | undefined>;
  canExport: ComputedRef<boolean>;
  set: (change: ExportDialogChange) => void;
  setColumn: (path: string, change: { isOn?: boolean; way?: ExportWay }) => void;
  /** Takes the defaults of the app again. */
  reset: () => void;
  /** Exports with these settings, and remembers them until the tab is closed. */
  run: () => void;
}

const PREVIEW_ROWS = 3;
const PREVIEW_ROWS_PHONE = 2;
/** A group has a line for each currency. */
const MAX_GROUP_LINES = 6;
/** They tell which currencies there are, and whether a key has a text. */
const SOME_ROWS = 100;
/** From here on it takes longer than one waits for without a word. */
const LONG = 20_000;
const FORMATS = ["xlsx", "csv"] as const;
const CONTENTS = ["rows", "groups", "both"] as const;

/** All that is remembered. */
type Choice = Required<Pick<ExportSettings, "format" | "content" | "totals" | "filters">> & {
  values: Record<string, ExportValue | readonly ExportValue[]>;
};

export function createExportDialog(
  state: ReactiveTableState,
  exporter: Pick<ExportButton, "run" | "options"> & Partial<Pick<ExportButton, "off">>,
  { choice, onChoice }: ExportDialogOptions = {},
): ExportDialog {
  const { options } = exporter;
  /** Why nothing can be exported now. */
  const whyNot = computed(() => exporter.off?.value ?? "");
  const share = requestShareOf(state);
  const t = (id: string, params?: Record<string, unknown>) =>
    state.textOptions.value.t!(id, params);
  const count = (value: number) =>
    getNumberFormat(state.textOptions.value.locale, {}).format(value);

  const previewRows = globalThis.matchMedia?.("(max-width: 639px)").matches
    ? PREVIEW_ROWS_PHONE
    : PREVIEW_ROWS;

  // ── What the columns are ────────────────────────────────────

  /** Some of what the table has loaded, from the top where it is there. */
  const rows = computed<Row[]>(() => {
    const cache = state.windowCache.value;
    const out: Row[] = [];
    for (let i = 0; i < SOME_ROWS; i++) {
      const row = cache.get(i);
      if (row) out.push(row);
    }
    return out.length > 0 ? out : state.results.value.slice(0, SOME_ROWS);
  });
  /** The dictionary texts that are there: a preview asks for none. */
  const textOptions = computed<CellTextOptions>(() => ({
    ...state.textOptions.value,
    valueText: (column, value) => state.valueText(column, value, { peek: true }),
  }));

  /** It has a text apart from its key. A dictionary may have none: then no loaded key has one. */
  function isName(column: ColumnDef): boolean {
    if (column.valueLabel) return true;
    if (!column.valueHelpInfo) return false;
    const keys = rows.value
      .flatMap((row) => getCellValue(row, column.path))
      .filter((key) => key !== null && key !== undefined && key !== "");
    const { valueText } = textOptions.value;
    return keys.length === 0 || keys.some((key) => valueText!(column, key));
  }
  /** One of a few, whose stored value is another than its text. */
  const isChoice = ({ options }: ColumnDef): boolean =>
    options !== undefined &&
    options.some(({ key, label, value }) => typeof value !== "boolean" && label !== key);

  const wayOf = (column: ColumnDef, values: ExportSettings["values"]): ExportWay => {
    const list = exportValuesOf(values, column.path);
    if (list.includes("raw")) return list.length > 1 ? "both" : "raw";
    return list.includes("cell") ? "cell" : "label";
  };
  const valuesFor = (column: ColumnDef, way: ExportWay): ExportValue | readonly ExportValue[] => {
    if (way !== "both") return way;
    return isChoice(column) ? ["cell", "raw"] : ["raw", "label"];
  };

  /** Whole, and with nothing that the dialog cannot show: what the app or an earlier time gives. */
  function choiceOf(given: ExportSettings): Choice {
    const { values } = given;
    const out: Choice["values"] = {};
    for (const column of state.allColumns.value) {
      const way = wayOf(column, values);
      const isPlain = way === "cell" || (way === "label" && !isName(column));
      // An amount in cents is never written as these here.
      if (!isPlain && !column.minor) out[column.path] = valuesFor(column, way);
    }
    return {
      format: given.format === "xlsx" ? "xlsx" : "csv",
      content: CONTENTS.find((content) => content === given.content) ?? "rows",
      totals: given.totals === true,
      filters: given.filters === true,
      values: out,
    };
  }

  // ── The settings ────────────────────────────────────────────

  const usual = computed(() => choiceOf(options.value));
  const place = `atscript-ui:export:${stableValueKey([
    state.tableDef.value?.type.id ?? globalThis.location?.pathname,
    dataOf(options.value),
  ])}`;
  const before = choice?.() ?? recall(place);
  const last = before && choiceOf({ ...options.value, ...before });
  const chosen = shallowRef<Choice>(last ?? usual.value);
  /** Not remembered: a column that is missing is easily overlooked. */
  const off = shallowRef<ReadonlySet<string>>(new Set());
  const sheet = ref<ExportPreviewSheet["key"]>("rows");

  const format = computed(() => chosen.value.format);
  const isExcel = computed(() => format.value === "xlsx");
  const hasGroups = computed(
    () => state.grouping.value !== null && state.grouping.value.by.length > 0,
  );
  /** The rows are searched, and the page has no totals then either. */
  const isSearched = computed(() => isWithoutTotals(state));
  const content = computed(() =>
    isExcel.value && hasGroups.value && !isSearched.value ? chosen.value.content : "rows",
  );
  const hasRows = computed(() => content.value !== "groups");
  const asked = computed(() => askedColumns(state, options.value));
  const kept = computed(() => asked.value.filter(({ path }) => !off.value.has(path)));

  /** Where the names cannot be chosen, those of the app count. */
  const values = computed(() => (hasRows.value ? chosen.value.values : usual.value.values));

  const wayTexts: Record<ExportWay, string> = {
    cell: "UI_EXPORT_AS_SHOWN",
    label: "UI_EXPORT_NAME",
    raw: "UI_EXPORT_KEY",
    both: "UI_EXPORT_NAME_AND_KEY",
  };
  const nameWays = computed(() =>
    (["cell", "label", "raw", "both"] as const).map((value) => ({
      value,
      text: t(wayTexts[value]),
    })),
  );
  const choiceWays = computed(() => [
    { value: "cell" as const, text: t("UI_EXPORT_CHOICE_TEXT") },
    { value: "raw" as const, text: t("UI_EXPORT_CHOICE_CODE") },
    { value: "both" as const, text: t("UI_EXPORT_CHOICE_BOTH") },
  ]);
  const columns = computed<ExportDialogColumn[]>(() => {
    if (!hasRows.value) return [];
    return asked.value.map((column) => {
      const ways = isName(column) ? nameWays.value : isChoice(column) ? choiceWays.value : [];
      return {
        path: column.path,
        label: column.label || column.path,
        isOn: !off.value.has(column.path),
        way: wayOf(column, chosen.value.values),
        ways,
      };
    });
  });
  const namedColumns = computed(() => asked.value.filter(isName));
  const names = computed(() => {
    const [first, ...others] = new Set(
      namedColumns.value.map((column) => wayOf(column, chosen.value.values)),
    );
    return others.length > 0 ? undefined : first;
  });

  function setWays(columns: readonly ColumnDef[], way: ExportWay): Choice["values"] {
    const next = { ...chosen.value.values };
    for (const column of columns) {
      if (way === "cell") delete next[column.path];
      else next[column.path] = valuesFor(column, way);
    }
    return next;
  }

  function set({ names: way, ...change }: ExportDialogChange): void {
    // Also those that are not visible now, for the next time.
    const named = way && state.allColumns.value.filter(isName);
    chosen.value = {
      ...chosen.value,
      ...change,
      ...(named && { values: setWays(named, way) }),
    };
    // What has changed is there to be seen.
    if (change.content) sheet.value = change.content === "groups" ? "groups" : "rows";
    else if (change.filters) sheet.value = "filters";
    else if (change.filters === undefined && hasRows.value) sheet.value = "rows";
  }

  function setColumn(path: string, { isOn, way }: { isOn?: boolean; way?: ExportWay }): void {
    if (isOn !== undefined) {
      const next = new Set(off.value);
      if (isOn) next.delete(path);
      else next.add(path);
      off.value = next;
    }
    const column = way && asked.value.find((one) => one.path === path);
    if (column) chosen.value = { ...chosen.value, values: setWays([column], way) };
    sheet.value = "rows";
  }

  // ── What it comes to ────────────────────────────────────────

  const shown = computed(() => share.shown.value?.());
  /** How many rows match; `undefined`: nobody knows. */
  const total = computed(() => {
    const [entry] = shown.value?.all?.totals[totalKey({ fn: "count", field: "*" })] ?? [];
    if (entry) return Number(entry.value);
    const { totalCount, totalCountKnown, grouping } = state;
    // A page with groups alone never asks for the rows.
    if (!totalCountKnown.value || (totalCount.value === 0 && grouping.value)) return undefined;
    return totalCount.value;
  });
  /** Those that will be in the file. */
  const wanted = computed(() =>
    total.value === undefined
      ? options.value.maxRows
      : Math.min(total.value, options.value.maxRows ?? Infinity),
  );
  const isTooLong = computed(
    () => isExcel.value && hasRows.value && (wanted.value ?? 0) > MAX_SHEET_ROWS,
  );

  const layout = computed(() => {
    const given = { ...options.value, values: values.value };
    return createSheets(state, {
      values: values.value,
      textOptions: textOptions.value,
      formatterOf: (column, value) => formatterOf(state, column, value, given),
      writeTotal,
    });
  });
  const rowsPart = computed(() => layout.value.rows(kept.value));
  const rowTotals = computed(() => rowsPart.value.totals());
  const hasRowTotals = computed(() => chosen.value.totals && !isSearched.value);

  /** The total as it is on the page, else one for each currency of the loaded rows, without a number. */
  const allRows = computed<TotalsGroup>(() => {
    const { all } = shown.value ?? {};
    const known = (total: GroupingTotal) => all?.totals[totalKey(total)];
    return {
      path: [],
      totals: Object.fromEntries(
        rowTotals.value.map((total) => [totalKey(total), known(total) ?? entriesOf(total)]),
      ),
    };
  });
  function entriesOf({ field }: GroupingTotal): TotalEntry[] {
    const column = state.allColumns.value.find(({ path }) => path === field);
    const paths = column ? measureRefs(column) : [];
    const found = new Map<string, TotalEntry>();
    for (const row of paths.length > 0 ? rows.value : []) {
      const refs = Object.fromEntries(paths.map((path) => [path, getCellValue(row, path)]));
      found.set(stableValueKey(refs), { value: undefined, refs });
    }
    if (found.size === 0) return [{ value: undefined }];
    return [...found].toSorted(([a], [b]) => (a < b ? -1 : 1)).map(([, entry]) => entry);
  }
  function writeTotal(
    { fn }: GroupingTotal,
    column: ColumnDef | undefined,
    { value, refs }: TotalEntry,
    isStored: boolean,
  ): XlsxCell {
    if (value === null || isStored) return null;
    /** Where the number will stand: what it will be. */
    const later = (...more: (string | undefined)[]) => ({
      value: [state.textOptions.value.t!(FN_TEXTS[fn]), ...more].filter(Boolean).join(" "),
      format: {},
    });
    if (!column || fn === "count" || fn === "countDistinct") {
      return value === undefined ? later() : { value: Number(value), format: { digits: 0 } };
    }
    const cell = numberCell(
      column,
      value === undefined ? 0 : fn === "avg" ? Number(value) : value,
      (path) => refs?.[path],
      state.textOptions.value.locale,
    );
    if (value !== undefined || typeof cell !== "object" || !cell || cell instanceof Date)
      return cell;
    const { currency, unit } = cell.format ?? {};
    return later(currency, unit);
  }

  const toPreview = (cells: readonly XlsxCell[]) =>
    cells.map((cell) => previewCell(cell, state.textOptions.value));
  /** The header stands at the side of what is below it. */
  function sheetOf(
    key: ExportPreviewSheet["key"],
    label: string,
    header: readonly string[],
    lines: readonly XlsxCell[][],
    rest: Partial<ExportPreviewSheet> = {},
  ): ExportPreviewSheet {
    const body = lines.map(toPreview);
    const totals = rest.totals ?? [];
    const head = header.map((text, i) => ({
      text,
      isNumber: [...body, ...totals].some((line) => line[i]?.text && line[i].isNumber),
    }));
    return {
      key,
      label,
      letters: header.map((_, i) => letterOf(i)),
      lines: rest.isList ? body : [head, ...body],
      isList: false,
      more: "",
      totals,
      ...rest,
    };
  }

  const moreRows = computed(() => {
    const start = Math.min(previewRows, rows.value.length);
    if (wanted.value === undefined) return t("UI_EXPORT_MORE_ROWS_OPEN");
    if (start === 0) return t("UI_EXPORT_ROWS", { count: count(wanted.value) });
    const rest = wanted.value - start;
    return rest > 0 ? t("UI_EXPORT_MORE_ROWS", { count: count(rest) }) : "";
  });
  const name = computed(() => exportFileName(options.value.filename));

  const sheets = computed<ExportPreviewSheet[]>(() => {
    if (!isExcel.value) return [];
    const out: ExportPreviewSheet[] = [];
    if (hasRows.value) {
      const { parts, totalLines } = rowsPart.value;
      const withTotals = hasRowTotals.value && rowTotals.value.length > 0;
      out.push(
        sheetOf(
          "rows",
          name.value,
          parts.map(({ label }) => label),
          rows.value.slice(0, previewRows).map((row) => parts.map((part) => part.cell(row))),
          {
            more: moreRows.value,
            totals: withTotals ? totalLines(allRows.value, rowTotals.value).map(toPreview) : [],
          },
        ),
      );
    }
    if (content.value !== "rows") {
      const { groups = [], all } = shown.value ?? {};
      const { by, totals } = state.grouping.value!;
      const part = layout.value.groups({ by, totals });
      // In the file the groups in the first one come before the second one.
      const first = groups.slice(0, by.length > 1 ? 1 : previewRows);
      out.push(
        sheetOf(
          "groups",
          t("UI_TABLE_GROUPS"),
          part.header.map(({ label }) => label),
          first.flatMap((group) => part.group(group)).slice(0, MAX_GROUP_LINES),
          {
            more: t("UI_EXPORT_MORE_GROUPS"),
            totals: all ? part.total(all).map(toPreview) : [],
          },
        ),
      );
    }
    if (chosen.value.filters) {
      const lines: XlsxCell[][] = [
        [t("UI_EXPORT_DATE"), new Date()],
        ...(hasRows.value && total.value !== undefined
          ? [[t("UI_GROUP_ROW_COUNT"), total.value]]
          : []),
        ...createFilterLines(state, { draft: true }).write(),
      ];
      const header = filterHeader(t).map(({ label }) => label);
      out.push(sheetOf("filters", t("UI_TABLE_FILTERS"), header, lines));
    }
    return out;
  });

  const csv = computed(() => {
    if (isExcel.value) return undefined;
    const { parts } = rowsPart.value;
    const given = { ...options.value, values: values.value };
    const read = parts.map(({ column, value }) => {
      const own = formatterOf(state, column, value, given);
      const usual = exportReader(column, textOptions.value, value);
      return (row: Row) => {
        const out = own(row);
        return out === undefined ? usual(row) : scalarOf(out, textOptions.value.timeZone);
      };
    });
    const text = toCsv(
      parts.map(({ label }) => label),
      rows.value.slice(0, previewRows).map((row) => read.map((one) => one(row))),
      { ...options.value.csv, bom: false },
    );
    return { text: text.trimEnd(), more: moreRows.value };
  });

  const canExport = computed(
    () => !whyNot.value && !isTooLong.value && (!hasRows.value || kept.value.length > 0),
  );
  const fileName = computed(() => `${datedName(name.value)}.${format.value}`);

  function toSettings(): ExportButtonRun {
    const isAll = off.value.size === 0;
    return {
      ...chosen.value,
      content: content.value,
      totals: hasRowTotals.value,
      values: values.value,
      filename: fileName.value,
      ...(!isAll && { columns: kept.value.map(({ path }) => path) }),
      // Without this mark Excel shows "Müller" as "MÃ¼ller".
      csv: { bom: true, ...options.value.csv },
    };
  }

  return {
    count: computed(() => {
      const isGroups = !hasRows.value;
      if (total.value === undefined) {
        return t(isGroups ? "UI_EXPORT_GROUPS_ALL" : "UI_EXPORT_ROWS_ALL");
      }
      if (isGroups) return t("UI_EXPORT_GROUPS_OF", { count: count(total.value) });
      return wanted.value === total.value
        ? t("UI_EXPORT_ROWS", { count: count(total.value) })
        : t("UI_EXPORT_PROGRESS", { count: count(wanted.value!), total: count(total.value) });
    }),
    scope: computed(() => {
      const out = new Map<string, string[]>();
      for (const [label, value] of createFilterLines(state, { draft: true }).write()) {
        out.set(str(label), [...(out.get(str(label)) ?? []), str(value)]);
      }
      return [...out].map(([label, words]) => `${label}: ${words.join(", ")}`);
    }),
    warning: computed(() =>
      isTooLong.value ? t("UI_EXPORT_TOO_LONG", { max: count(MAX_SHEET_ROWS) }) : whyNot.value,
    ),
    hint: computed(() =>
      !isTooLong.value && hasRows.value && (wanted.value ?? 0) > LONG ? t("UI_EXPORT_LONG") : "",
    ),
    isFromLastTime: computed(
      () => last !== undefined && isSame(chosen.value, last) && !isSame(chosen.value, usual.value),
    ),
    format,
    formats: computed(() =>
      FORMATS.map((value) => ({ value, text: value === "xlsx" ? "Excel" : "CSV" })),
    ),
    content,
    contents: computed(() =>
      hasGroups.value
        ? CONTENTS.map((value) => ({
            value,
            text: t(
              {
                rows: "UI_EXPORT_CONTENT_ROWS",
                groups: "UI_EXPORT_CONTENT_GROUPS",
                both: "UI_EXPORT_CONTENT_BOTH",
              }[value],
            ),
          }))
        : [],
    ),
    names,
    ways: computed(() => (hasRows.value && namedColumns.value.length > 0 ? nameWays.value : [])),
    totals: computed(() => chosen.value.totals),
    totalsNote: computed(() => {
      if (!isExcel.value) return t("UI_EXPORT_ONLY_EXCEL");
      const isMissed = isSearched.value && (hasGroups.value || rowTotals.value.length > 0);
      return isMissed ? t("UI_GROUP_NO_SEARCH") : "";
    }),
    // The sheet with the groups has them in any case.
    hasTotals: computed(() => hasRows.value && rowTotals.value.length > 0),
    filters: computed(() => chosen.value.filters),
    columns,
    columnsText: computed(() => {
      const isOfTable = !Array.isArray(options.value.columns);
      const params = { count: count(kept.value.length), total: count(asked.value.length) };
      return off.value.size === 0 && isOfTable
        ? t("UI_EXPORT_COLUMNS_ALL", params)
        : t("UI_EXPORT_COLUMNS_SOME", params);
    }),
    fileName,
    sheets,
    sheet: computed({
      // One that is no longer there gives way to the first.
      get: () =>
        (sheets.value.find(({ key }) => key === sheet.value) ?? sheets.value[0])?.key ?? "rows",
      set: (key) => (sheet.value = key),
    }),
    csv,
    canExport,
    set,
    setColumn,
    reset() {
      chosen.value = usual.value;
      off.value = new Set();
      remember(place, undefined);
      onChoice?.(undefined);
    },
    run() {
      if (!canExport.value) return;
      remember(place, chosen.value);
      onChoice?.(chosen.value);
      void exporter.run(toSettings());
    },
    start: () => () => {},
  };
}

/** The defaults of the app, as they are written: what is loaded by now makes no other place. */
const dataOf = (given: ExportSettings) =>
  (["filename", "format", "content", "totals", "filters", "values"] as const).map(
    (name) => given[name],
  );
const isSame = (a: Choice, b: Choice): boolean => stableValueKey(a) === stableValueKey(b);

/** The name with the day, unless it has one: the exports of a week can then be told apart. */
function datedName(name: string): string {
  if (/\d{4}-\d\d-\d\d/.test(name)) return name;
  const now = new Date();
  const two = (value: number) => String(value).padStart(2, "0");
  return `${name}-${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}

const letterOf = (index: number): string =>
  (index >= 26 ? letterOf(Math.floor(index / 26) - 1) : "") +
  String.fromCharCode(65 + (index % 26));

// ── Until the tab is closed ───────────────────────────────────

function recall(place: string): ExportSettings | undefined {
  try {
    const kept: unknown = JSON.parse(sessionStorage.getItem(place) ?? "null");
    return typeof kept === "object" && kept !== null ? kept : undefined;
  } catch {
    // There is no storage, or something else in it.
    return undefined;
  }
}
function remember(place: string, choice: Choice | undefined): void {
  try {
    if (choice) sessionStorage.setItem(place, JSON.stringify(choice));
    else sessionStorage.removeItem(place);
  } catch {
    // Without a storage it is as it was at first.
  }
}

// ── A cell as Excel shows it ──────────────────────────────────

const DAY = { year: "numeric", month: "numeric", day: "numeric" } as const;
const MOMENT = { ...DAY, hour: "2-digit", minute: "2-digit" } as const;

function previewCell(cell: XlsxCell, { locale, timeZone }: CellTextOptions): ExportPreviewCell {
  const isPlain = typeof cell !== "object" || cell === null || cell instanceof Date;
  const value = isPlain ? cell : cell.value;
  const format = isPlain ? undefined : cell.format;
  if (value === null || value === undefined) return { text: "", isNumber: false };
  if (value instanceof Date || format?.date) {
    const found = toDate(value);
    if (!found) return { text: str(value), isNumber: false };
    const isDay = format?.date === "day";
    const zone = found.dateOnly ? "UTC" : timeZone;
    const text = new Intl.DateTimeFormat(locale, { ...(isDay ? DAY : MOMENT), timeZone: zone });
    return { text: text.format(found.date), isNumber: true };
  }
  if (typeof value === "boolean") return { text: String(value).toUpperCase(), isNumber: false };
  const isNumber = typeof value === "number" || format !== undefined;
  if (!isNumber || value === "" || Number.isNaN(Number(value))) {
    return { text: String(value), isNumber };
  }
  const { currency, unit, digits } = format ?? {};
  const text = getNumberFormat(locale, {
    useGrouping: currency !== undefined,
    minimumFractionDigits: digits ?? 0,
    maximumFractionDigits: digits ?? 10,
  }).format(value as number);
  return { text: [currency, text, unit].filter(Boolean).join(" "), isNumber: true };
}
