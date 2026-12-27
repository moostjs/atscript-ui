import { defineShortcuts } from "vunor/theme";

export const asObjectShortcuts = defineShortcuts({
  "as-object-empty":
    "layer-0 border-1 border-dashed rounded-r2 p-$m flex flex-col items-start gap-$s",
  // A long name takes two lines on a narrow phone.
  "as-object-empty-add":
    "c8-chrome inline-flex items-center gap-$xs max-w-full min-h-fingertip-s py-$xxs px-$m rounded-base font-600 text-callout text-start disabled-soft",
  "as-object-empty-add-icon": "text-[1.2em] leading-none shrink-0",
});
