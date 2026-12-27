import dbPlugin from "@atscript/db/plugin";
import ts from "@atscript/typescript";
import uiPlugin from "@atscript/ui/plugin";

export default { rootDir: ".", plugins: [ts(), dbPlugin(), uiPlugin()] };
