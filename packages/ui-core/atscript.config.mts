import { defineConfig } from "@atscript/core";
import ts from "@atscript/typescript";
import { dbPlugin } from "@atscript/db/plugin";
import uiPlugin from "@atscript/ui/plugin";
import uiFnsPlugin from "@atscript/ui-fns/plugin";

export default defineConfig({
  rootDir: "src",
  plugins: [ts(), dbPlugin(), uiPlugin(), uiFnsPlugin()],
  format: "dts",
});
