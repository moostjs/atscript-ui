import type { ComponentPropsWithoutRef } from "react";
import { classOf, styleOf } from "../class-names";

/** The attributes React names otherwise, of those that make sense on a cell. */
const NAMES: Readonly<Record<string, string>> = {
  accesskey: "accessKey",
  colspan: "colSpan",
  contenteditable: "contentEditable",
  rowspan: "rowSpan",
  spellcheck: "spellCheck",
  tabindex: "tabIndex",
};

/** What the model's annotations say about an element, as React's props. */
export function reactAttributes(
  bindings: Readonly<Record<string, unknown>>,
): ComponentPropsWithoutRef<"td"> {
  const props: Record<string, unknown> = {};
  for (const [name, value] of Object.entries(bindings)) {
    if (name === "class") props.className = classOf(value) || undefined;
    else if (name === "style") props.style = styleOf(value);
    else props[NAMES[name] ?? name] = value;
  }
  return props;
}
