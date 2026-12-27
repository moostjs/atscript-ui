import { defineShortcuts, whenHover } from "vunor/theme";

export const asDropdownShortcuts = defineShortcuts({
  "as-dropdown": "relative inline-flex items-center min-w-0 max-w-full",
  "as-dropdown-anchor": "relative",
  "as-dropdown-trigger": {
    "": "inline-flex items-center gap-$xs h-fingertip-xs px-$s border-1 bg-transparent text-callout text-current/65 rounded-base cursor-pointer leading-none transition-all duration-120 disabled-soft",
    [`${whenHover}not-disabled:`]: "border-current-hl text-current-hl",
  },
  "as-dropdown-menu":
    "scope-primary popup-card absolute top-full left-0 z-[50] min-w-[10em] mt-$xs py-$xs",
  "as-dropdown-item": {
    "": "block w-full min-h-fingertip-xs px-$m py-$xs border-0 bg-transparent text-current text-left cursor-pointer",
    [whenHover]: "layer-3 text-current-hl",
  },
  "as-dropdown-item--active": "bg-current-hl/10 text-current-hl font-500",

  "as-variant-trigger": {
    "": "inline-flex items-center gap-$xs min-w-0 max-w-full h-fingertip-xs pl-$s pr-$xs text-callout font-500 leading-none border-1 layer-0 rounded-base cursor-pointer transition-all duration-120 disabled-soft",
    [`${whenHover}not-disabled:`]: "scope-primary bg-current-hl/10 text-current-hl",
    // Hide the picker when its host collapsible is closed — variant is only
    // switchable while the body is expanded. Array/leaf-context triggers
    // (no `<details>` ancestor) are unaffected.
    "[details:not([open])_&]:": "hidden",
  },
  "as-variant-trigger-text": "min-w-0 truncate leading-normal",
  "as-variant-trigger-caret": "text-current/65 text-[1.1em] flex-shrink-0 pointer-events-none",
});
