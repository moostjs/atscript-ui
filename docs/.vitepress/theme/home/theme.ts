import { reactive } from "vue";

/** The options of `asPresetVunor()` that the page lets one change. The defaults come first. */
export const CHOICES = {
  primary: ["#2563eb", "#0f766e", "#be123c", "#1f2937"],
  radius: ["4px", "0px", "12px"],
  height: ["2.6em", "2.1em", "3.1em"],
} as const;

/** All drawings of the page follow it. */
export const theme = reactive({
  primary: CHOICES.primary[0] as string,
  radius: CHOICES.radius[0] as string,
  height: CHOICES.height[0] as string,
});
