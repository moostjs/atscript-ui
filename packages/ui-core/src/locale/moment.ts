/** The time of day for a moment of today, with its date for another day: "14:05". */
export function formatMoment(
  at: number,
  { locale, timeZone }: { locale?: string; timeZone?: string },
): string {
  const day = new Intl.DateTimeFormat(locale, { timeZone, dateStyle: "medium" });
  const isToday = day.format(at) === day.format(Date.now());
  return new Intl.DateTimeFormat(locale, {
    timeZone,
    timeStyle: "short",
    ...(!isToday && { dateStyle: "medium" }),
  }).format(at);
}
