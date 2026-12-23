import type { CSSProperties } from "react";

/** The names that are set, joined for `className`. */
export function cx(...names: (string | false | null | undefined)[]): string {
  return names.filter(Boolean).join(" ");
}

/** The keys that are on, as class names. */
export function classesOn(classes: Readonly<Record<string, boolean>>): string {
  return cx(...Object.entries(classes).map(([name, on]) => on && name));
}

/** A class in any of the forms an annotation or a hook gives one, for `className`: a text, an object with the names that are on, or a list of these. */
export function classOf(value: unknown): string {
  if (!value || typeof value !== "object") return typeof value === "string" ? value : "";
  if (Array.isArray(value)) return cx(...value.map(classOf));
  return classesOn(value as Record<string, boolean>);
}

/** `@ui.form.styles` as React takes it: from CSS text, an object with CSS or script names, or a list of both. */
export function styleOf(styles: unknown): CSSProperties | undefined {
  if (!styles) return undefined;
  if (Array.isArray(styles)) return Object.assign({}, ...styles.map(styleOf)) as CSSProperties;
  const entries =
    typeof styles === "string"
      ? styles
          // A `;` or `:` inside brackets or quotes (`url("data:…;…")`) ends nothing.
          .split(/;(?![^(]*\))/)
          .map((rule) => [rule.slice(0, rule.indexOf(":")), rule.slice(rule.indexOf(":") + 1)])
      : Object.entries(styles as Record<string, unknown>);
  return Object.fromEntries(
    entries
      .map(([name, value]) => [
        propertyName(name!.trim()),
        typeof value === "string" ? value.trim() : value,
      ])
      .filter(([name]) => name),
  ) as CSSProperties;
}

/** `background-color` → `backgroundColor`; a custom property (`--x`) stays. */
function propertyName(name: string): string {
  if (name.startsWith("--")) return name;
  return name
    .replace(/^-ms-/, "ms-")
    .replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase());
}
