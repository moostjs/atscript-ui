/** The tab a cmd / ctrl + digit asks for, when it can be shown. */
export function tabOfKey<T extends string>(
  event: KeyboardEvent,
  tabs: readonly T[],
  isAvailable?: (tab: T) => boolean,
): T | undefined {
  if (!event.metaKey && !event.ctrlKey) return undefined;
  const tab = tabs[Number.parseInt(event.key, 10) - 1];
  return tab !== undefined && isAvailable?.(tab) !== false ? tab : undefined;
}
