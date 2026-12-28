/**
 * Where the saved views of the pages "views in the browser" are. A real app moves them once, with
 * the version that has an endpoint for them; here a button does it, and another one goes back.
 */
const KEY = "demo-views-on-the-server";

export function areViewsMoved(): boolean {
  try {
    return localStorage.getItem(KEY) !== null;
  } catch {
    return false;
  }
}

export function setViewsMoved(moved: boolean): void {
  if (moved) localStorage.setItem(KEY, "1");
  else localStorage.removeItem(KEY);
}
