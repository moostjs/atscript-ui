import type { DatabaseSync, SQLInputValue, StatementSync } from "node:sqlite";
import type { TSqliteDriver, TSqliteRunResult, TSqliteStatementOptions } from "@atscript/db-sqlite";

/** Statements kept prepared; the oldest gives way. */
const MAX_STATEMENTS = 256;

/**
 * The parameters as `better-sqlite3` takes them: `undefined` is NULL. It refuses a boolean, a date
 * or an object; `node:sqlite` would store a boolean as a number, and read an object that comes
 * first as named parameters, which moves all others by one.
 */
const bound = (params: unknown[] = []) =>
  params.map((value) => {
    if (value === undefined || value === null) return null;
    if (typeof value === "boolean" || (typeof value === "object" && !ArrayBuffer.isView(value))) {
      throw new TypeError("SQLite binds numbers, strings, bigints, buffers and null only");
    }
    return value as SQLInputValue;
  });

/** A row as `better-sqlite3` gives it: a plain object, a blob as a `Buffer`. */
function plainRow(row: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = { ...row };
  for (const key in out) {
    const value = out[key];
    if (value instanceof Uint8Array) {
      out[key] = Buffer.from(value.buffer, value.byteOffset, value.byteLength);
    }
  }
  return out;
}

/**
 * SQLite as Node has it built in, for a place without native addons (`DEMO_SQLITE=node`). It
 * answers as the `better-sqlite3` driver of `@atscript/db-sqlite` does.
 */
export class NodeSqliteDriver implements TSqliteDriver {
  private readonly db: DatabaseSync;
  private readonly statements = new Map<string, StatementSync>();

  constructor(path: string) {
    // Not an import: a Node that does not know it runs the demo with the other driver.
    const sqlite = process.getBuiltinModule("node:sqlite");
    this.db = new sqlite.DatabaseSync(path, { timeout: 5000 });
  }

  private statement(sql: string, opts?: TSqliteStatementOptions): StatementSync {
    let statement = this.statements.get(sql);
    if (!statement) {
      statement = this.db.prepare(sql);
      // A pragma can hold the schema of the moment it was prepared at.
      if (!/^\s*pragma\b/i.test(sql)) {
        this.statements.set(sql, statement);
        if (this.statements.size > MAX_STATEMENTS) {
          this.statements.delete(this.statements.keys().next().value!);
        }
      }
    }
    statement.setReadBigInts(opts?.bigInts === true);
    return statement;
  }

  run(sql: string, params?: unknown[], opts?: TSqliteStatementOptions): TSqliteRunResult {
    const { changes, lastInsertRowid } = this.statement(sql, opts).run(...bound(params));
    return { changes: Number(changes), lastInsertRowid };
  }

  all<T = Record<string, unknown>>(
    sql: string,
    params?: unknown[],
    opts?: TSqliteStatementOptions,
  ): T[] {
    return this.statement(sql, opts)
      .all(...bound(params))
      .map(plainRow) as T[];
  }

  get<T = Record<string, unknown>>(
    sql: string,
    params?: unknown[],
    opts?: TSqliteStatementOptions,
  ): T | null {
    const row = this.statement(sql, opts).get(...bound(params));
    return row ? (plainRow(row) as T) : null;
  }

  exec(sql: string): void {
    this.db.exec(sql);
    // Only what changes tables makes the statements useless, not a transaction or a pragma.
    if (!/^\s*(begin|commit|rollback|savepoint|release|pragma)\b[^;]*;?\s*$/i.test(sql)) {
      this.statements.clear();
    }
  }

  registerFunction(
    name: string,
    fn: (...args: any[]) => unknown,
    opts?: { deterministic?: boolean },
  ): void {
    const { deterministic = false } = opts ?? {};
    this.db.function(name, { deterministic }, fn as (...args: unknown[]) => SQLInputValue);
  }

  close(): void {
    this.statements.clear();
    if (this.db.isOpen) this.db.close();
  }
}
