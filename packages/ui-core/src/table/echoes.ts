/** Time in which an app may hand back what it was told, in ms. */
export const ECHO_MS = 2000;

/**
 * What an app was told and has not handed back yet. One that stores a value later than it hears of
 * it (a debounced store, a router) hands back an older one while a newer one is on its way: taken
 * over, it would undo what the user has done since.
 */
export function createEchoes<T>(same: (a: T, b: T) => boolean) {
  let sent: { value: T; at: number }[] = [];
  const recent = () => {
    const since = Date.now() - ECHO_MS;
    return sent.filter((one) => one.at >= since);
  };
  return {
    sent(value: T): void {
      sent = [...recent(), { value, at: Date.now() }];
    },
    /** Whether `value`, handed over now, is such an older one. */
    isLate(value: T): boolean {
      const waiting = recent();
      const index = waiting.findIndex((one) => same(one.value, value));
      sent = index < 0 ? [] : waiting.slice(index + 1);
      return sent.length > 0;
    },
  };
}
