// The shop of the pictures, to look at it in the browser and to work on its pages.
import { fileURLToPath } from "node:url";
import { createServer } from "vite";
import { pictures } from "./pictures.mjs";
import { writeTypes } from "./write-types.mjs";

const here = fileURLToPath(new URL(".", import.meta.url));
writeTypes();
const server = await createServer({ configFile: `${here}vite.config.ts` });
await server.listen();
for (const [name, { page, props = {} }] of Object.entries(pictures))
  console.log(
    `${name}\n  ${server.resolvedUrls.local[0]}?page=${page}&props=${encodeURIComponent(JSON.stringify(props))}`,
  );
console.log("With &dark for the dark ones");
