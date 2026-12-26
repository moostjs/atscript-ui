import { expect, it } from "vitest";
import { componentClasses } from "../generated/component-classes";
import { AS_CLASS_RE } from "../kebab";
import { allShortcuts } from "../shortcuts";

/**
 * An app's CSS has the `as-*` shortcuts of the generated list only. The list is read from the
 * source of the components, so a name a component puts together at run time is missing from it,
 * unless a comment in that component spells it out. Every shortcut is therefore in the list or here.
 */

/** For the markup of apps: no component renders them. */
const FOR_APPS = /^as-(page|fpill)(-|$)|^as-status-badge$/;

/** The look of the new settings for groups and totals. TODO: goes with the components that are built from it. */
const NOT_BUILT_YET =
  /^as-(chosen-list|add-list|stepper|name-bubble|grouping-(panel|menu-title|btn-path|bar-(wide|phone)|chip-into)|group-rows-dialog-actions|column-menu-item-(note|reason)|th-label-(name|total))(-|$)|^as-grouping-config-/;

const NOT_IN_LIST = new Set([
  // Parts that other shortcuts are made of.
  "as-description",
  "as-overlay",
  "as-overlay-icon",
  "as-close-btn",
  "as-hit-area",
  "as-dialog-close",
  // A marker without CSS.
  "as-row-actions-more",
  // No component renders them.
  "as-array-error",
  "as-dropdown-anchor",
  "as-dropdown-trigger",
  "as-filter-btn-clear",
  "as-filter-value-help-table",
  "as-preset-dialog-row-meta",
  "as-preset-dialog-section",
  "as-preset-picker",
  "as-preset-picker-item-fav",
  "as-preset-picker-item-icon",
  "as-qr-code-error",
  "as-table-loading",
  "as-tag-chip",
  "as-virtual-row",
]);

const listed = new Set(Object.values(componentClasses).flat());
const missing = Object.keys(allShortcuts).filter(
  (name) => AS_CLASS_RE.test(name) && !FOR_APPS.test(name) && !listed.has(name),
);

it("every as-* shortcut reaches an app's CSS, or is a known exception", () => {
  expect(missing.filter((name) => !NOT_IN_LIST.has(name) && !NOT_BUILT_YET.test(name))).toEqual([]);
});

it("the exceptions are all still needed", () => {
  expect([...NOT_IN_LIST].filter((name) => !missing.includes(name))).toEqual([]);
});
