import ts from "@atscript/typescript";
import uiPlugin from "@atscript/ui/plugin";

export default { rootDir: "src", plugins: [ts(), uiPlugin()] };
