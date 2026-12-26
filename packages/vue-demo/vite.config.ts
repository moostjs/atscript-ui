import atscript from "unplugin-atscript/vite";
import swc from "unplugin-swc";
import UnoCSS from "unocss/vite";
import vue from "@vitejs/plugin-vue";
import { defineConfig } from "vite";
import { moostVite } from "@moostjs/vite";

// `pnpm run bundle` (scripts/bundle.mjs): the server runs without a `node_modules`.
const online = process.env.VITE_DEMO_ONLINE === "1";

export default defineConfig({
  server: { port: Number(process.env.PORT ?? 3200) },
  plugins: [
    atscript() as any,
    UnoCSS(),
    vue(),
    moostVite({
      entry: "/src/server/main.ts",
      middleware: true,
      prefix: "/api",
      ssrEntry: "/src/entry-server.ts",
      sourcemap: !online,
    }),
    swc.vite(),
  ],
  resolve: {
    alias: {
      "@": new URL("./src", import.meta.url).pathname,
    },
  },
  oxc: false,
  ssr: online
    ? { noExternal: true }
    : // No list of what to bundle: what it does not name would load a `moost` of its own.
      { external: ["better-sqlite3", "vue", "vue-router", "@vue/server-renderer"] },
});
