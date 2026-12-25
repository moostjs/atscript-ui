import { defineShortcuts } from "vunor/theme";
import { inputBase } from "../form/_shared";

// Read-only field with a trailing copy button — bordered shell hugs both,
// the input is borderless inside (like the AsNumber/AsDecimal shell family).
export const asCopyShortcuts = defineShortcuts({
  "as-copy-row": `flex w-full items-stretch gap-0 ${inputBase} px-0 py-0`,
  // Drop layer/height so the input is fully transparent and lets the button's
  // `h-fingertip-m` set the row height — `items-stretch` then centers the
  // text vertically inside the shell instead of pinning it to the top.
  "as-copy-input":
    "flex-1 min-w-0 !bg-transparent !border-0 !outline-0 !ring-0 !shadow-none px-$s text-body text-scope-dark-0 dark:text-scope-light-0 font-mono",
  // `multiline`: the text line by line, the button below it, so that it covers no line.
  "as-copy-block": {
    "": "scope-primary layer-0 border-1 rounded-base flex flex-col w-full box-border",
    "[&>.as-copy-btn]:": "self-end",
    // On paper: black on white, also from a dark page, and nothing to click.
    "print:": "!bg-white !border-black",
    "print:[&>.as-copy-btn]:": "!hidden",
  },
  // `columns: <most> <least width>`: two columns as soon as both fit into the component
  // (from about 480 px), one below. The lines run down the first, then down the second.
  "as-copy-lines": {
    "": "m-0 px-$s pt-$s text-body font-mono leading-[1.6] whitespace-pre-wrap [overflow-wrap:anywhere] [columns:2_14rem] gap-$m text-scope-dark-0 dark:text-scope-light-0",
    "print:": "!text-black pb-$s",
  },
  "as-copy-btn":
    "c8-flat scope-primary btn h-fingertip-m px-$s gap-$xxs cursor-pointer disabled-soft",
  "as-copy-icon": "text-[1.15em]",
  "as-copy-label": "text-callout",
});
