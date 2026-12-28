// When a WebKit run on a Mac may begin and go on. No browser is needed for that.
import { expect, test } from "@playwright/test";

import { LIMITS, reasonToStop } from "../helpers/webkit-limit";

const { toStart, inRun, growth } = LIMITS;
const on = (surfaces?: number) => ({ surfaces, isDisplayOff: false });

test("WebKit begins up to the limit, with the display on", () => {
  expect(reasonToStop(on(900))).toBeUndefined();
  expect(reasonToStop(on(toStart))).toBeUndefined();
  expect(reasonToStop(on(toStart + 1))).toContain(
    `not started: macOS has ${toStart + 1} IOSurfaces, more than ${toStart}.`,
  );
  expect(reasonToStop({ surfaces: 900, isDisplayOff: true })).toContain(
    "not started: the display is off",
  );
});

test("it goes on until the number, its growth or the display says no", () => {
  expect(reasonToStop(on(900 + growth), 900)).toBeUndefined();
  expect(reasonToStop(on(901 + growth), 900)).toContain(
    `run was ended: the IOSurfaces of macOS grew from 900 to ${901 + growth}`,
  );
  expect(reasonToStop(on(inRun), toStart)).toBeUndefined();
  expect(reasonToStop(on(inRun + 1), toStart)).toContain(`has ${inRun + 1} IOSurfaces`);
  expect(reasonToStop({ surfaces: 900, isDisplayOff: true }, 900)).toContain(
    "run was ended: the display is off",
  );
});

test("without the number it stops; with an unknown display it goes by the number", () => {
  expect(reasonToStop(on(undefined))).toContain("gives no number");
  expect(reasonToStop(on(undefined), 900)).toContain("gives no number");
  expect(reasonToStop({ surfaces: 900, isDisplayOff: undefined })).toBeUndefined();
  expect(reasonToStop({ surfaces: toStart + 1, isDisplayOff: undefined })).toBeDefined();
});
