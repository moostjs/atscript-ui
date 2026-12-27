import type { UseTableOptions } from "@atscript/react-table";
import { clientForTable } from "@atscript/vue-demo/src/client/api/client-factory";
import { onActionToast } from "@atscript/vue-demo/src/client/api/error-bus";

type OnAction = Parameters<NonNullable<UseTableOptions["onAction"]>>;
type Action = OnAction[0];
type Result = OnAction[2];
type Outcome = NonNullable<Extract<Result, { kind: "backend" }>["target"]>;
type Row = Record<string, unknown>;

let toasts = 0;
const toast = (ok: boolean, message: string) =>
  onActionToast.emit({ id: `t-${++toasts}`, ok, message });

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** `{ username: "bob" }` as "bob". */
const textOf = (id: unknown) => Object.values((id ?? {}) as Row).join("/");
const textOfIds = (ids: unknown[]) => ids.map(textOf).filter(Boolean).join(", ");

/** What an action of the table did, as a message; and the two actions the page does itself. */
export function onAction(
  path: string,
  apiPath: string,
  action: Action,
  ids: unknown[],
  result: Result,
): void {
  if (action.processor === "custom" && action.name === "export-csv") {
    if (!navigator.onLine) {
      toast(false, "Not possible offline");
      return;
    }
    toast(true, `Exporting ${path} (${ids.length || "all"} rows)…`);
    void downloadCsv(apiPath, ids).catch((error) =>
      toast(false, `Export failed: ${messageOf(error)}`),
    );
    return;
  }
  if (action.processor === "custom" && action.name === "copy-invite-link") {
    copyInviteLink(textOf(ids[0]));
    return;
  }
  const label = action.label || action.name;
  if (!result.ok) {
    toast(false, `${label} failed: ${result.error.message}`);
  } else if (result.kind === "navigate") {
    toast(true, `Open → ${textOfIds(ids)}`);
  } else if (result.kind === "remove") {
    toast(true, `Deleted ${(result.data as { deletedCount?: number })?.deletedCount ?? 1} row(s).`);
  } else if (result.kind === "backend") {
    const data = result.data as { ok?: boolean; message?: string } | undefined;
    const said = result.target
      ? `${label}: ${describeOutcome(result.target, result.message)}`
      : (data?.message ?? result.message ?? `${label} ok`);
    toast(data?.ok !== false, said);
  }
}

/** Of an action on every row that matches: "12 of 15 rows processed, 3 skipped". */
function describeOutcome({ matched, summary }: Outcome, message?: string): string {
  if (!summary) return message ?? `${matched} matching row(s)`;
  const parts = [message ?? `${summary.processed} of ${summary.matched} rows processed`];
  if (summary.skipped.length > 0) parts.push(`${summary.skipped.length} skipped`);
  if (summary.failed.length > 0) parts.push(`${summary.failed.length} failed`);
  return parts.join(", ");
}

function copyInviteLink(user: string) {
  if (!user) {
    toast(false, "No user identifier available");
    return;
  }
  void navigator.clipboard?.writeText(`${location.origin}/invite/${encodeURIComponent(user)}`).then(
    () => toast(true, `Copied invite link for ${user}`),
    () => toast(false, `Couldn't copy invite link for ${user}`),
  );
}

function csvCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  const text = typeof value === "string" ? value : JSON.stringify(value);
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function csvOf(rows: Row[]): string {
  const headers = Object.keys(rows[0] ?? {});
  return [headers, ...rows.map((row) => headers.map((name) => csvCell(row[name])))]
    .map((line) => line.join(","))
    .join("\n");
}

/** The rows with these ids, or the first 5000. */
async function downloadCsv(apiPath: string, ids: unknown[]) {
  const filter = ids.length > 0 ? { id: { $in: ids } } : {};
  const query = { filter, controls: { $limit: 5000 } } as never;
  const rows = (await clientForTable(apiPath).query(query)) as Row[];
  const url = URL.createObjectURL(new Blob([csvOf(rows)], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `${apiPath}-${Date.now()}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}
