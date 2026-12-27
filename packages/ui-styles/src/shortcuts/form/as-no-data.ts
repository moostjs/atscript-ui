import { defineShortcuts, whenEnabled, whenHover } from "vunor/theme";

// The "Not set" placeholder switches an optional field on. On a disabled /
// read-only field it is inert (`data-disabled`): no pointer, no hover swap.
const placeholder = {
  [whenEnabled]: "cursor-pointer",
  [`${whenHover}${whenEnabled}`]: "border-current-hl text-current-hl bg-current-hl/10",
};

// The height of the input that takes its place goes by the size of the text (`em`): only the words
// and the icon inside are smaller.
export const asNoDataShortcuts = defineShortcuts({
  "as-no-data": {
    "": "flex items-center justify-center gap-$s h-fingertip-m px-$m w-full box-border border-1 border-dashed rounded-base bg-transparent text-current/65 transition-all duration-140",
    ...placeholder,
  },
  "as-no-data-textarea": {
    "": "flex items-center justify-center gap-$s min-h-[6.2em] py-$s px-$m w-full box-border border-1 border-dashed rounded-base bg-transparent text-current/65 transition-all duration-140",
    ...placeholder,
  },
  "as-no-data-text": "text-callout min-w-[6em]",
  "as-no-data-icon":
    "inline-flex items-center justify-center text-callout leading-none flex-shrink-0 [&>span]:text-[1.4em]",
});
