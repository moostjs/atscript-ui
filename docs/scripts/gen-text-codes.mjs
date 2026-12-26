// Writes the tables of `api/ui-text-codes.md` from the built `@atscript/ui`. With `--check` it only says
// whether the page is out of date.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { docs, generated } from "./pages.mjs";

const PAGE = "api/ui-text-codes.md";
const file = join(docs, "../packages/ui/dist/messages.mjs");
if (!existsSync(file)) throw new Error("@atscript/ui is not built: run `pnpm build` first.");
const { AS_UI_MESSAGES } = await import(pathToFileURL(file).href);

/** The groups by the start of the code. What fits none of them is used everywhere. */
const GROUPS = {
  UI_: "Everywhere",
  UI_FORM_: "Forms",
  UI_TABLE_: "Tables",
  UI_GROUP_: "Groups and totals",
  UI_CHART_: "Charts",
  UI_KPI_: "Key figures",
  UI_EXPORT: "Export",
  UI_FILTER_: "Filters",
  UI_DATE: "Date shortcuts",
  UI_ACTION_: "Actions of a table",
  UI_PRESET_: "Saved views",
  UI_WF_: "Workflows",
  UI_AOOTH_: "Sign-in components",
};
const prefixes = Object.keys(GROUPS).toSorted((a, b) => b.length - a.length);
const groupOf = (code) => GROUPS[prefixes.find((prefix) => code.startsWith(prefix))];

const byGroup = Map.groupBy(Object.entries(AS_UI_MESSAGES), ([code]) => groupOf(code));
/** As plain text: the code marks keep `*`, `<` and `{` as they are. */
const cell = (text) => `\`${text.replaceAll("|", "\\|")}\``;

const text = Object.values(GROUPS)
  .filter((group) => byGroup.has(group))
  .map((group) => {
    const rows = byGroup.get(group).map(([code, english]) => `| \`${code}\` | ${cell(english)} |`);
    return [`## ${group}`, "", "| Code | English text |", "| --- | --- |", ...rows].join("\n");
  })
  .join("\n\n");

const check = process.argv.includes("--check");
if (!generated(PAGE, text, { check }) && check) {
  console.log(`docs/${PAGE} is out of date: run \`node docs/scripts/gen-text-codes.mjs\`.`);
  process.exitCode = 1;
}
