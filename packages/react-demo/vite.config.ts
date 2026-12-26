import atscript from "unplugin-atscript/vite";
import swc from "unplugin-swc";
import UnoCSS from "unocss/vite";
import { defineConfig } from "vite";
import { moostVite } from "@moostjs/vite";

// `pnpm run bundle` (../vue-demo/scripts/bundle.mjs): the server runs without a `node_modules`.
const online = process.env.VITE_DEMO_ONLINE === "1";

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
      ssrEntry: "/src/ssr.ts",
      sourcemap: !online,
    }),
    // The decorators of the server, and JSX.
    swc.vite({ jsc: { transform: { react: { runtime: "automatic" } } } }),
  ],
  oxc: false,
  ssr: online
    ? { noExternal: true }
    : {
        noExternal: ["@moostjs/vite", "@atscript/vue-demo"],
        external: ["vue", "react", "react-dom"],
      },
});
