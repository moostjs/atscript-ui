import { fileURLToPath } from "node:url";
import demo from "@atscript/vue-demo/uno.config";
import type { UserConfig } from "unocss";

/** The styles of the Vue demo, for what this one renders. */
export default {
  ...demo,
  content: { filesystem: [fileURLToPath(new URL("src/**/*.tsx", import.meta.url))] },
} as UserConfig;
