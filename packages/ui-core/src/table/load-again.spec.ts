import { expect, it, vi } from "vitest";
import { addressAfter, loadAgain } from "./load-again";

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

it("loads a part until it is there", async () => {
  const load = vi.fn<() => Promise<{ a: number }>>();
  load.mockRejectedValueOnce(new Error("offline")).mockResolvedValue({ a: 1 });
  const part = loadAgain(load, ({ a }) => a === 1);
  await expect(part()).rejects.toThrow("offline");
  expect(await part()).toEqual({ a: 1 });
});

it("takes no chunk whose names a bundler has changed", async () => {
  const address = "data:text/javascript,export const x = 1";
  const refused = new TypeError("Failed to fetch dynamically imported module: https://a.example/1");
  const parse = vi.spyOn(URL.prototype, "href", "get").mockReturnValue(address);
  const part = loadAgain<{ a?: number }>(
    () => Promise.reject(refused),
    ({ a }) => a === 1,
  );
  await expect(part()).rejects.toThrow("Failed to fetch");
  await expect(part()).rejects.toThrow("could not be loaded again");
  parse.mockRestore();
});
