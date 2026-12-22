/** A piece of a consent text. */
export type ConsentSegment =
  | { kind: "text"; value: string }
  | { kind: "link"; label: string; href: string };

// `matchAll` clones the regex internally, so module-scope reuse is safe
// across calls — no `lastIndex` reset needed.
const MD_LINK_RE = /\[([^\]]+)\]\(([^)]+)\)/g;
const SAFE_SCHEME_RE = /^(?:https?:\/\/|mailto:)/i;

/**
 * The text and links of a consent text. Recognizes `[label](url)` where label has no `]` and url
 * has no `)`. Only safe schemes make a link — http(s) and mailto. Anything else stays plain
 * bracketed text: failing closed keeps the label visible and never links `javascript:`.
 */
export function parseConsentText(text: string): ConsentSegment[] {
  const segments: ConsentSegment[] = [];
  let lastIndex = 0;
  for (const match of text.matchAll(MD_LINK_RE)) {
    const [full, label, href] = match;
    const idx = match.index ?? 0;
    if (idx > lastIndex) {
      segments.push({ kind: "text", value: text.slice(lastIndex, idx) });
    }
    if (SAFE_SCHEME_RE.test(href)) {
      segments.push({ kind: "link", label, href });
    } else {
      // Unsafe / unknown scheme — fail closed, render the source verbatim.
      segments.push({ kind: "text", value: full });
    }
    lastIndex = idx + full.length;
  }
  if (lastIndex < text.length) {
    segments.push({ kind: "text", value: text.slice(lastIndex) });
  }
  return segments;
}

/** `ids` with `id` appended (the order of the user's clicks) or left out; `ids` itself when unchanged. */
export function toggleConsent(ids: string[], id: string, on: boolean): string[] {
  if (ids.includes(id) === on) return ids;
  return on ? [...ids, id] : ids.filter((v) => v !== id);
}
