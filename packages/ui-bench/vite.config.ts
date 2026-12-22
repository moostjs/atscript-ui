import UnoCSS from "unocss/vite";
import vue from "@vitejs/plugin-vue";
import { defineConfig } from "vite";

// Client-only app: no SSR, no server. The library packages resolve through
// their built `dist/` folders (package.json `exports`), like any consumer.
export default defineConfig({
  server: { port: Number(process.env.PORT ?? 3300) },
  // `as any`: comparing the plugin types can exceed TypeScript's depth limit.
  plugins: [UnoCSS() as any, vue()],
});
