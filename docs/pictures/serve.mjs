// The shop of the pictures, to look at it in the browser and to work on its pages.
import { globSync } from "node:fs";
import { basename } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const here = fileURLToPath(new URL(".", import.meta.url));
const server = await createServer({ configFile: `${here}vite.config.ts` });
await server.listen();
for (const file of globSync("pages/*.vue", { cwd: here }))
  console.log(`${server.resolvedUrls.local[0]}?page=${basename(file, ".vue")}   and &dark`);
