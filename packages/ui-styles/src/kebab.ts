export function kebabize(pascal: string): string {
  return pascal
    .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1-$2")
    .toLowerCase();
}

/**
 * atscript-ui's own class names — `as-*` shortcuts and `i-as-*` icons — the
 * only classes the per-component safelist carries.
 */
export const AS_CLASS_RE = /^(as-|i-as-)/;
