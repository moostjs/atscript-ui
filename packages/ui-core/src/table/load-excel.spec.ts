import { expect, it } from "vitest";
import { addressAfter } from "./load-excel";

it("asks for the code again at another address, which Chrome and Firefox tell", () => {
  const chrome = "Failed to fetch dynamically imported module: https://a.example/js/x-1.js";
  expect(addressAfter(new TypeError(chrome), 1)).toBe("https://a.example/js/x-1.js?retry=1");
  const firefox = "error loading dynamically imported module: https://a.example/x.js?v=5&retry=1";
  expect(addressAfter(new TypeError(firefox), 2)).toBe("https://a.example/x.js?v=5&retry=2");
});

it("leaves the import as it is when the error tells none", () => {
  expect(addressAfter(new TypeError("Importing a module script failed."), 1)).toBeUndefined();
  // Webpack asks for its chunk again by itself.
  const webpack = "Loading chunk 7 failed.\n(error: https://a.example/7.js)";
  expect(addressAfter(new Error(webpack), 1)).toBeUndefined();
  expect(addressAfter("offline", 1)).toBeUndefined();
});
