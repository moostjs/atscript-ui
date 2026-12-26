// Makes `out/` in the package it runs in (vue-demo or react-demo), the version for the internet
// (`src/online.ts`): `out/app` runs alone, with Node 26 and without a `node_modules`, and `out/seed`
// has the database to start with. The server takes it from DEMO_DB_PATH (default: `.data/demo.db`):
// `cd out/app && DEMO_DB_PATH=../seed/demo.db PORT=4000 node dist/server/server.js`.
import { spawnSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const vueDemo = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const out = resolve("out");
const db = join(out, "seed/demo.db");

function run(cwd, command, ...args) {
  const env = { ...process.env, NODE_ENV: "production", VITE_DEMO_ONLINE: "1", DEMO_DB_PATH: db };
  delete env.DEMO_TEST_MODE;
  const { status, error } = spawnSync(command, args, { cwd, env, stdio: "inherit" });
  if (status !== 0) throw error ?? new Error(`${command} ${args.join(" ")} ended with ${status}`);
}

rmSync(out, { recursive: true, force: true });
mkdirSync(dirname(db), { recursive: true });
run(process.cwd(), "vp", "build", "--outDir", "out/app/dist");
run(vueDemo, process.execPath, "scripts/db-setup.mjs");
writeFileSync(
  join(out, "app/package.json"),
  `${JSON.stringify({ private: true, type: "module" })}\n`,
);
console.log(`Made ${out}`);
