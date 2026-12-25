// Headings that went to another page, or got another id. A server never sees `#…`, so the site itself
// follows them: `theme/moved-headings.ts`. A page that goes is in `public/_redirects`.

/** The old page with the id of the heading → the new address. */
export const movedHeadings: Record<string, string> = {
  // "/tables/filtering#week-filters": "/tables/date-filters#weeks",
};

/**
 * Where a heading is now. `#week-filters-react`, the block for React below the heading, leads to the
 * new heading with React chosen.
 */
export function movedTo(page: string, id: string, map = movedHeadings): string | undefined {
  const own = map[`${page}#${id}`];
  if (own) return own;
  const [, heading, framework] = /^(.+)-(vue|react)(?:-\d+)?$/.exec(id) ?? [];
  const target = heading && map[`${page}#${heading}`];
  if (!target || URL.canParse(target)) return target;
  const { pathname, hash } = new URL(target, "http://docs");
  return `${pathname}?framework=${framework}${hash}`;
}
