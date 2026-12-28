import { execFile } from "node:child_process";
import { writeSync } from "node:fs";
import { promisify } from "node:util";

/**
 * WebKit on a Mac gets each picture of a page (screenshot, frame of a video) from WindowServer, as an
 * "IOSurface". All programs together can have 65,535 of them; at the limit WindowServer ends the
 * whole login, with everything that is open. That happened on 28 December 2026, in runs with the
 * display off. Usual are 900 to 4,000. So a run begins only with much room, and ends long before the
 * limit, or as soon as it takes more than any run should.
 */
export const LIMITS = { toStart: 8_000, inRun: 10_000, growth: 3_000 };

/** `undefined`: it could not be read. */
export interface MacGraphics {
  surfaces: number | undefined;
  isDisplayOff: boolean | undefined;
}

export const IS_WEBKIT_ON_MAC =
  process.platform === "darwin" && process.env.E2E_BROWSER === "webkit";

const ON_GITHUB = "run WebKit on GitHub, with a branch `ci/<name>`";
const FREE = `To free them, sign out of macOS and in again. Or ${ON_GITHUB}.`;

/** Why WebKit may not begin; with `before`, the number at the start: why it may not go on. */
export function reasonToStop(now: MacGraphics, before?: number): string | undefined {
  const { surfaces, isDisplayOff } = now;
  const isRunning = before !== undefined;
  const said = isRunning ? "The WebKit run was ended" : "WebKit was not started";
  if (isDisplayOff)
    return `${said}: the display is off, and WebKit has crashed the login of macOS that way. Wake the display, or ${ON_GITHUB}.`;
  if (surfaces === undefined)
    return `${said}: \`ioclasscount IOSurface\` gives no number, so the limit of macOS cannot be watched. Instead, ${ON_GITHUB}.`;
  const limit = isRunning ? LIMITS.inRun : LIMITS.toStart;
  if (surfaces > limit)
    return `${said}: macOS has ${surfaces} IOSurfaces, more than ${limit}. At 65535 the login crashes. ${FREE}`;
  if (isRunning && surfaces - before > LIMITS.growth)
    return `${said}: the IOSurfaces of macOS grew from ${before} to ${surfaces}, by more than ${LIMITS.growth}. At 65535 the login crashes. ${FREE}`;
  return undefined;
}

const run = promisify(execFile);
const DISPLAY = `ObjC.import("CoreGraphics"); $.CGDisplayIsAsleep($.CGMainDisplayID())`;

async function answer(command: string, args: string[]): Promise<string> {
  try {
    return (await run(command, args, { timeout: 3_000, killSignal: "SIGKILL" })).stdout;
  } catch {
    return "";
  }
}

async function lookAtMac(): Promise<MacGraphics> {
  const [surfaces, display] = await Promise.all([
    answer("/usr/sbin/ioclasscount", ["IOSurface"]),
    answer("/usr/bin/osascript", ["-l", "JavaScript", "-e", DISPLAY]),
  ]);
  const count = /IOSurface = (\d+)/.exec(surfaces)?.[1];
  const asleep = /^[01]$/.exec(display.trim())?.[0];
  return {
    surfaces: count === undefined ? undefined : Number(count),
    isDisplayOff: asleep === undefined ? undefined : asleep === "1",
  };
}

/**
 * Throws if WebKit may not begin. Else it gives a function to call before the first test: from then
 * on it looks every second, in the process of the runner, whatever the tests do.
 */
export async function limitWebkit(look = lookAtMac): Promise<() => void> {
  const start = await look();
  const reason = reasonToStop(start);
  // Without the stack: the reason is all there is to read.
  if (reason) throw Object.assign(new Error(reason), { stack: reason });
  if (start.isDisplayOff === undefined)
    console.warn("Whether the display is on is unknown: only the number of IOSurfaces is watched.");
  const before = start.surfaces!;

  return async function watch() {
    const stop = reasonToStop(await look(), before);
    if (stop) endRun(stop);
    else setTimeout(watch, 1_000).unref();
  };
}

const SECONDS_TO_CLOSE = 5;

/**
 * As Ctrl+C does it: Playwright closes the browsers and calls the teardown for the servers. It
 * waits for a test that hangs, so what is still there after some seconds is killed.
 */
function endRun(reason: string): void {
  console.error(`\n${reason}\n`);
  process.on("exit", () => writeSync(2, `\n${reason}\n`));
  process.kill(process.pid, "SIGINT");
  setTimeout(killAll, SECONDS_TO_CLOSE * 1_000).unref();
}

async function killAll(): Promise<void> {
  try {
    const own = await descendants();
    const { default: closeServers } = await import("../global-teardown");
    await closeServers();
    // The tests first: a browser that dies would only fail them.
    for (const pid of own) killProcess(pid);
  } finally {
    process.exit(130);
  }
}

function killProcess(pid: number): void {
  try {
    process.kill(pid, "SIGKILL");
  } catch {
    // It has ended by itself.
  }
}

/** The processes that this one has started, and theirs: tests, browsers and servers. */
async function descendants(): Promise<number[]> {
  const { stdout } = await run("/bin/ps", ["-axo", "pid=,ppid="]);
  const all = stdout
    .trim()
    .split("\n")
    .map((line) => line.trim().split(/\s+/).map(Number));
  const own = [process.pid];
  for (const parent of own) for (const [pid, of] of all) if (of === parent) own.push(pid);
  return own.slice(1);
}
