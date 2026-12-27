import dbPlugin from "@atscript/db/plugin";
import wfPlugin from "@atscript/moost-wf/plugin";
import ts from "@atscript/typescript";
import uiFnsPlugin from "@atscript/ui-fns/plugin";
import uiPlugin from "@atscript/ui/plugin";

export default { rootDir: ".", plugins: [ts(), dbPlugin(), uiPlugin(), uiFnsPlugin(), wfPlugin()] };
