import { defineShortcuts, whenEnabled, whenHover } from "vunor/theme";

// The "Not set" placeholder switches an optional field on. On a disabled /
// read-only field it is inert (`data-disabled`): no pointer, no hover swap.
const placeholder = {
  [whenEnabled]: "cursor-pointer",
  [`${whenHover}${whenEnabled}`]: "border-current-hl text-current-hl bg-current-hl/10",
};

export const asNoDataShortcuts = defineShortcuts({
  "as-no-data": {
    "": "flex items-center justify-center gap-$s h-fingertip-m px-$m w-full border-1 border-dashed rounded-base bg-transparent text-current/60 text-callout transition-all duration-140",
    ...placeholder,
  },
  "as-no-data-textarea": {
    "": "flex items-center justify-center gap-$s min-h-[5rem] py-$s px-$m w-full border-1 border-dashed rounded-base bg-transparent text-current/60 text-callout transition-all duration-140",
    ...placeholder,
  },
  "as-no-data-text": "font-mono text-callout tracking-wide min-w-[8em]",
  "as-no-data-icon":
    "inline-flex items-center justify-center leading-none flex-shrink-0 [&>span]:text-[1.4em]",
});
