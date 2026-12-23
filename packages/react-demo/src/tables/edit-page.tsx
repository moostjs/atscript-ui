import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { VersionMismatchError } from "@atscript/db-client";
import { AsForm, createDefaultTypes } from "@atscript/react-form";
import { createFormDef, deserializeServedType, type FormDef } from "@atscript/ui";
import { clientForTable } from "@atscript/vue-demo/src/client/api/client-factory";
import { useMe } from "../api/me";

type Row = Record<string, unknown>;

interface Loaded {
  def: FormDef;
  formData: { value: Row };
  primaryKeys: readonly string[];
}

const types = createDefaultTypes();
const messageOf = (error: unknown) => (error as Error).message;
const pick = (row: Row, fields: readonly string[]): Row =>
  Object.fromEntries(fields.map((field) => [field, row[field]]));

async function load(tablePath: string, id: string): Promise<Loaded> {
  const client = clientForTable(tablePath);
  const meta = await client.meta();
  // The address has the id people read, such as a user's name, which need not be the primary key.
  const [idField, ...more] = meta.preferredId ?? meta.primaryKeys ?? [];
  const row = await client.one(idField && more.length === 0 ? { [idField]: id } : (id as never));
  if (!row) throw new Error("Record not found");
  return {
    def: createFormDef(deserializeServedType(meta.type), {
      mode: "edit",
      versionColumn: meta.versionColumn,
      metaFields: meta.fields,
    }),
    formData: { value: row as Row },
    primaryKeys: meta.primaryKeys ?? [],
  };
}

/** One row of a table as a form, made from the table's own metadata. */
export function EditPage({ tablePath, id }: { tablePath: string; id: string }) {
  const navigate = useNavigate();
  const me = useMe();
  const [loaded, setLoaded] = useState<Loaded>();
  const [error, setError] = useState<string>();
  const [status, setStatus] = useState<"saving" | "saved" | "deleting">();
  useEffect(() => {
    let current = true;
    load(tablePath, id).then(
      (next) => current && setLoaded(next),
      (reason) => current && setError(messageOf(reason)),
    );
    return () => {
      current = false;
    };
  }, [tablePath, id]);

  async function run(doing: "saving" | "deleting", request: () => Promise<unknown>) {
    setStatus(doing);
    setError(undefined);
    try {
      await request();
      setStatus("saved");
      return true;
    } catch (reason) {
      setStatus(undefined);
      setError(
        reason instanceof VersionMismatchError
          ? `Row changed since you opened the form (current version: ${reason.currentVersion}). Reload the page to continue.`
          : messageOf(reason),
      );
      return false;
    }
  }

  async function remove({ formData, primaryKeys }: Loaded) {
    if (!window.confirm(`Delete ${tablePath} #${id}? This cannot be undone.`)) return;
    const key = pick(formData.value, primaryKeys);
    if (await run("deleting", () => clientForTable(tablePath).remove(key))) {
      await navigate(`/${tablePath}`);
    }
  }

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="as-page-narrow">
        <div className="as-page-eyebrow">atscript-ui demo · {tablePath}</div>
        <header className="as-page-header">
          <h1 className="as-page-title flex-1">
            Edit {tablePath} #{id}
          </h1>
          {status === "saving" && <span className="text-callout text-current/60">saving…</span>}
          {status === "saved" && (
            <span className="text-callout scope-good text-current-hl">saved</span>
          )}
          {loaded && me?.permissions[tablePath]?.write && (
            <button
              type="button"
              disabled={status === "deleting"}
              className="c8-flat scope-error inline-flex items-center gap-$s h-fingertip-m px-$m border-1 rounded-base font-600 cursor-pointer disabled:opacity-50"
              onClick={() => void remove(loaded)}
            >
              <span className="i-ph:trash" aria-hidden="true" />
              <span>{status === "deleting" ? "Deleting…" : "Delete"}</span>
            </button>
          )}
        </header>
        {!loaded && !error && <p className="text-current/60">Loading…</p>}
        {error ? (
          <p className="scope-error text-current-hl">Error: {error}</p>
        ) : (
          loaded && (
            <AsForm
              def={loaded.def}
              formData={loaded.formData}
              types={types}
              onSubmit={(data) =>
                void run("saving", () => clientForTable(tablePath).update(data as never))
              }
            />
          )
        )}
      </div>
    </div>
  );
}
