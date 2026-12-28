import { defineShortcuts, whenHover } from "vunor/theme";
import { popupLevel } from "../common/levels";
import { whenForcedColors } from "../form/_shared";
import { menuItemBase, menuItemHighlight, menuItemIconHl, menuItemReason } from "./_shared";

export const asColumnMenuShortcuts = defineShortcuts({
  "as-column-menu-content": `scope-primary popup-card ${popupLevel} whitespace-nowrap py-$xs min-w-[14em]`,
  // Above a group of entries, in every menu.
  "as-column-menu-label":
    "px-$m pt-$s pb-$xs text-callout uppercase tracking-wider text-current/65 select-none",
  "as-column-menu-item": {
    "": menuItemBase,
    ...menuItemHighlight,
    "aria-[disabled=true]:": "text-current/40 cursor-default",
    [`${whenForcedColors}aria-[disabled=true]:`]: "text-[GrayText]",
    "[&:is([aria-disabled=true])_.as-column-menu-item-icon]:": "opacity-40",
  },
  "as-column-menu-item-icon": "inline-flex text-[1.25em] text-current/65 shrink-0",
  "as-column-menu-item-label": "flex-1 min-w-0 overflow-hidden text-ellipsis",
  // What belongs to the name, such as the period of a field.
  "as-column-menu-item-detail": "text-current-hl",
  "as-column-menu-item-hint":
    "inline-flex items-center justify-center min-w-[1.5em] h-[1.5em] px-$xs rounded-r0 layer-2 text-callout font-mono font-600 text-current/70 leading-none shrink-0",
  "as-column-menu-item-badge":
    "inline-flex items-center justify-center min-w-[1.5em] h-[1.5em] px-$xs rounded-r0 bg-current-hl/10 text-current-hl text-callout as-digits font-600 leading-none shrink-0",
  // Why an item is not available: a few words at the end, or a line of its own in the label.
  "as-column-menu-item-note": "text-callout text-current/65 shrink-0",
  "as-column-menu-item-reason": menuItemReason,
  "as-column-menu-item-active": `bg-current-hl/10 text-current-hl font-500 ${menuItemIconHl}`,
  "as-column-menu-item-danger": {
    "": `scope-error text-current-hl ${menuItemIconHl}`,
    [whenHover]: "bg-current-hl/10",
    "data-[highlighted]:": "bg-current-hl/10",
  },
  "as-column-menu-separator": "h-0 my-$xs border-t-1",
});
