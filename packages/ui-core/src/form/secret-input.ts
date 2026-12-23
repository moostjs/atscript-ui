/** Whether an input is for a password or a one-time code: what it holds stays out of the page's HTML. */
export const isSecretInput = (type?: string | null, autocomplete?: string | null): boolean =>
  type === "password" ||
  /(^|\s)(one-time-code|current-password|new-password)(\s|$)/i.test(autocomplete ?? "");
