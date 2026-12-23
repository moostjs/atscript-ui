import atscript from "unplugin-atscript/vite";
import swc from "unplugin-swc";
import UnoCSS from "unocss/vite";
import { defineConfig } from "vite";
import { moostVite } from "@moostjs/vite";

export default defineConfig({
  publicDir: "../vue-demo/public",
  server: { port: Number(process.env.PORT ?? 3201) },
  plugins: [
    atscript() as any,
    UnoCSS(),
    moostVite({
      entry: "/src/server.js",
      middleware: true,
      prefix: "/api",
      ssrEntry: "/src/entry-server.tsx",
    }),
    // The decorators of the server, and JSX.
    swc.vite({ jsc: { transform: { react: { runtime: "automatic" } } } }),
  ],
  oxc: false,
  ssr: {
    noExternal: ["@moostjs/vite", "@atscript/vue-demo"],
    external: ["vue", "react", "react-dom"],
  },
});
