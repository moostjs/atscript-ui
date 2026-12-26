// The server renders each page for an unknown theme, light. A page that takes the dark one while it
// hydrates differs from this HTML, and Vue and React say so in the console. Read-only.

import { expect, test } from "../fixtures";

const PAGES = ["/", "/orders", "/preferences", "/forms-demo/dates"];

const DARK = { appearance: "dark" };
const CHOSEN: Record<string, string> = {
  "as-app-prefs:vuedemo": JSON.stringify(DARK),
  "atscript-ui:demo:appearance": DARK.appearance,
};
const ROW = { id: "own", type: "appConf", app: "vuedemo", user: "admin", data: DARK };

for (const theme of ["system", "stored"] as const) {
  test.describe(`17.7 a page in dark mode hydrates without a warning: ${theme}`, () => {
    test.use({ colorScheme: theme === "system" ? "dark" : "light" });

    for (const path of PAGES) {
      test(path, async ({ page }) => {
        const warnings: string[] = [];
        page.on("console", (message) => {
          if (/hydrat/iu.test(message.text())) warnings.push(message.text());
        });
        if (theme === "stored") {
          await page.addInitScript((entries) => {
            for (const [key, value] of Object.entries(entries)) localStorage.setItem(key, value);
          }, CHOSEN);
          await page.route(/_presets\/query\?.*appConf/u, (route) =>
            route.fulfill({ json: [ROW] }),
          );
        }
        await page.goto(path);
        await expect(page.locator("html")).toHaveClass("dark");
        expect(warnings).toEqual([]);
        // An attribute that differs is not corrected: the button offered the dark mode again.
        await expect(page.getByRole("button", { name: "Switch to light mode" })).toBeAttached();
      });
    }
  });
}
