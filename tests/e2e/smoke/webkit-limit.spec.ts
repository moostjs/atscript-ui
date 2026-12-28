// When a WebKit run on a Mac may begin and go on. No browser is needed for that.
import { expect, test } from "@playwright/test";

import { LIMITS, reasonToStop } from "../helpers/webkit-limit";

const { toStart, inRun } = LIMITS;

test("WebKit begins and goes on up to the limit of each", () => {
  expect(reasonToStop(toStart, "toStart")).toBeUndefined();
  expect(reasonToStop(toStart + 1, "toStart")).toContain(
    `not started: macOS has ${toStart + 1} IOSurfaces, more than ${toStart}.`,
  );
  expect(reasonToStop(inRun, "inRun")).toBeUndefined();
  expect(reasonToStop(inRun + 1, "inRun")).toContain(
    `run was ended: macOS has ${inRun + 1} IOSurfaces, more than ${inRun}.`,
  );
});

test("a healthy run has room, also if each of four workers needs the most that was measured", () => {
  expect(toStart + 4 * 2_113).toBeLessThan(inRun);
});

test("without the number it stops", () => {
  expect(reasonToStop(undefined, "toStart")).toContain("not started");
  expect(reasonToStop(undefined, "inRun")).toContain("run was ended");
});
