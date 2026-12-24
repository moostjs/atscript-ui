// Per-worker `baseURL` fixture. Overrides Playwright's built-in `baseURL`
// (set as `undefined` in `playwright.config.ts`) with `http://localhost:
// ${BASE_PORT + parallelIndex}` so each worker routes to its own demo-server
// replica spawned in `global-setup.ts`.
//
// This file also re-exports the Playwright types specs use (Locator, Page,
// BrowserContext, …) so a spec only needs ONE import line:
//
//   import { test, expect, type Page } from "../fixtures";
//
// The auth-setup project is intentionally pinned to replica 0 — `auth.setup.ts`
// imports `test` from `@playwright/test` directly and uses `SERVER_URL`.

import { test as base, expect, type Page } from "@playwright/test";

import { BASE_PORT } from "./global-setup";

let hasScripts = true;

/**
 * `goto` and `reload` of `page` come back once the app runs. The page is the server's HTML before
 * that, and what a test types then is lost: "networkidle" may be over by then. A spec about that
 * time opens its page with `waitUntil: "commit"`. A page without the app (an answer of the API) has
 * nothing to wait for, nor has a browser without scripts.
 */
function waitForApp(page: Page): void {
  async function comesToRun(waitUntil?: string) {
    if (!hasScripts || waitUntil === "commit") return;
    await page.waitForFunction(
      () => !document.querySelector("#app") || "hydrated" in document.documentElement.dataset,
    );
  }
  const goto = page.goto.bind(page);
  page.goto = async (url, options) => {
    const response = await goto(url, options);
    await comesToRun(options?.waitUntil);
    return response;
  };
  const reload = page.reload.bind(page);
  page.reload = async (options) => {
    const response = await reload(options);
    await comesToRun(options?.waitUntil);
    return response;
  };
}

export const test = base.extend<{ scripts: void }, { workerBaseURL: string }>({
  scripts: [
    async ({ javaScriptEnabled }, use) => {
      hasScripts = javaScriptEnabled !== false;
      await use();
    },
    { auto: true },
  ],
  // Of the browser, so that the pages a spec opens for another user are in.
  browser: [
    async ({ browser }, use) => {
      const newContext = browser.newContext.bind(browser);
      browser.newContext = async (options) => {
        const context = await newContext(options);
        context.on("page", waitForApp);
        return context;
      };
      await use(browser);
    },
    { scope: "worker" },
  ],
  workerBaseURL: [
    // eslint-disable-next-line no-empty-pattern -- Playwright fixture signature
    async ({}, use, workerInfo) => {
      // `TEST_WORKER_INDEX` (= Playwright's `workerIndex`) is unbounded —
      // it increments every time a worker process restarts (e.g. between
      // test files for isolation), so it can exceed `workers - 1`. Helpers
      // (`request.ts`, `seed.ts`, `outlet.ts`) need the bounded
      // `parallelIndex` to map to one of the spawned replicas, so we stamp
      // it onto `process.env` here. Worker-scoped fixtures fire once per
      // worker process before any test runs, so by the time a helper is
      // invoked the env var is already set in the same process.
      process.env.TEST_PARALLEL_INDEX = String(workerInfo.parallelIndex);
      await use(`http://localhost:${BASE_PORT + workerInfo.parallelIndex}`);
    },
    // `auto: true` so the fixture (and the env-var stamp) fires for every
    // test, even tests whose signature doesn't destructure `baseURL` /
    // `workerBaseURL` (e.g. raw-HTTP probes that build their own
    // `APIRequestContext` via `newAnonRequestContext()`).
    { scope: "worker", auto: true },
  ],
  baseURL: async ({ workerBaseURL }, use) => {
    await use(workerBaseURL);
  },
});

export { expect };

export type {
  APIRequestContext,
  Browser,
  BrowserContext,
  ConsoleMessage,
  Locator,
  Page,
} from "@playwright/test";
