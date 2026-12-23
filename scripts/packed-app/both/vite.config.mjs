import { globSync } from "node:fs";
import react from "@vitejs/plugin-react";
import vue from "@vitejs/plugin-vue";
import atscript from "unplugin-atscript/vite";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [atscript(), react(), vue()],
  build: {
    chunkSizeWarningLimit: 2000,
    rollupOptions: { input: globSync("*.html", { cwd: import.meta.dirname }) },
  },
});
