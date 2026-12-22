import { fileURLToPath } from "node:url";
import { allShortcuts, asPresetVunor } from "@atscript/ui-styles";
import { defineConfig, type UserConfig } from "unocss";
import { vunorShortcuts } from "vunor/theme";

const hereDir = fileURLToPath(new URL(".", import.meta.url));

// Same wiring as the demo app: the vunor preset with the atscript-ui
// component-class extractor, and every `as-*` shortcut. The window table
// measures its row height from the DOM, so the real CSS must be in place.
export default defineConfig({
  content: {
    filesystem: [`${hereDir}src/**/*.{vue,ts}`],
  },
  presets: [...asPresetVunor()],
  shortcuts: [vunorShortcuts(allShortcuts)],
  // Row-action icons are painted from `/meta` values, which the static
  // extractor never sees.
  safelist: ["i-as-check", "i-as-copy", "i-as-trash", "i-as-star", "i-as-pin"],
}) as UserConfig;
