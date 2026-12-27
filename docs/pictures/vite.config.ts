import { fileURLToPath } from "node:url";
import { moostVite } from "@moostjs/vite";
import vue from "@vitejs/plugin-vue";
import UnoCSS from "unocss/vite";
import atscript from "unplugin-atscript/vite";
import { defineConfig } from "vite";

const at = (file: string) => fileURLToPath(new URL(file, import.meta.url));

// The shop of the pictures, with its server at `/api`. `make.mjs` starts it, and `serve.mjs`, to
// look at a page in the browser.
export default defineConfig({
  root: at("."),
  cacheDir: "../node_modules/.vite-pictures",
  server: { fs: { allow: ["../.."] } },
  plugins: [
    atscript(),
    vue(),
    UnoCSS({ configFile: at("uno.config.ts") }),
    moostVite({ entry: "/server/main.ts", middleware: true, prefix: "/api" }),
  ],
});
