import { allShortcuts, asPresetVunor } from "@atscript/ui-styles";
import { defineConfig, type UserConfig } from "unocss";
import { vunorShortcuts } from "vunor/theme";

// The default look: a picture shows what a reader gets without a theme of their own.
export default defineConfig({
  content: { pipeline: { include: [/\.(vue|tsx?|as)($|\?)/] } },
  presets: asPresetVunor(),
  shortcuts: [vunorShortcuts(allShortcuts)],
}) as UserConfig;
