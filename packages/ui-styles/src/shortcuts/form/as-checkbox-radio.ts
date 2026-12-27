import { defineShortcuts } from "vunor/theme";
import { nativeDark } from "./_shared";

export const asCheckboxRadioShortcuts = defineShortcuts({
  "as-checkbox-field": {
    "[&_label]:": "flex items-center gap-$s text-current cursor-pointer font-normal flex-1 min-w-0",
    "[&_input[type=checkbox]]:": `scope-primary size-[1em] m-0 p-0 border-0 shadow-none bg-transparent [accent-color:rgb(var(--current-hl))] cursor-pointer ${nativeDark}`,
  },
  "as-checkbox-row": "flex items-center gap-$s w-full",
  // Read-only value text (`Yes` / `No` or the `@ui.literalLabel` label) in place of the checkbox.
  "as-checkbox-value": "font-medium",
  // Visual cue for the tri-state indeterminate (`undefined`) value.
  "as-checkbox-indeterminate": "opacity-65",
  "as-radio-group": {
    "": "flex flex-col gap-$s",
    "[&_label]:": "flex items-center gap-$s text-current cursor-pointer font-normal",
    // The radio stands beside the label; the sentence starts where the label does.
    "[&_label:has(>.as-radio-description)]:": "grid grid-cols-[auto_1fr] gap-y-0",
    // A choice without a group after one: apart from it, or it looks like one of the group.
    "[&_.as-radio-section+label]:": "mt-$s",
    "[&_input[type=radio]]:": `scope-primary size-[1em] m-0 p-0 border-0 shadow-none bg-transparent [accent-color:rgb(var(--current-hl))] cursor-pointer ${nativeDark}`,
  },
  // The choices of one `group`, under its heading.
  "as-radio-section": "flex flex-col gap-$s [&:not(:first-child)]:mt-$xs",
  "as-radio-heading": "text-callout font-600 text-current/65",
  // The sentence that explains a choice (third argument of `@ui.literalLabel`).
  "as-radio-description": "as-description col-start-2",
});
