import { execFile } from "node:child_process";
import { writeSync } from "node:fs";
import { promisify } from "node:util";

/**
 * WebKit on a Mac gets each picture of a page from WindowServer, as an "IOSurface". All programs
 * together can have 65,535 of them; at the limit WindowServer ends the whole login, with everything
 * that is open. That happened on 28 December 2026: with a display that is off, the pictures of a
 * video are never given back until the next login. So there are no videos (`playwright.config.ts`).
 *
 * Without them all come back, but a run needs some for a while: with the display off 2,100 were
 * measured, for one worker as for three, with it on 340. So a run from `toStart` stays far below
 * `inRun`, also if each of four workers needed that many, and at `inRun` there is time to end it.
 * Usual are 900 to 4,000.
 */
export const LIMITS = { toStart: 8_000, inRun: 20_000 };

export const IS_WEBKIT_ON_MAC =
  process.platform === "darwin" && process.env.E2E_BROWSER === "webkit";

const INSTEAD =
  "To free them, sign out of macOS and in again. Or run WebKit on GitHub, with a branch `ci/<name>`.";

/** Why WebKit may not begin, or go on. `surfaces` is `undefined` if the number could not be read. */
export function reasonToStop(
  surfaces: number | undefined,
  limit: keyof typeof LIMITS,
): string | undefined {
  if (surfaces !== undefined && surfaces <= LIMITS[limit]) return undefined;
  const said = limit === "inRun" ? "The WebKit run was ended" : "WebKit was not started";
  return surfaces === undefined
    ? `${said}: \`ioclasscount IOSurface\` gives no number, so the limit of macOS cannot be watched.`
    : `${said}: macOS has ${surfaces} IOSurfaces, more than ${LIMITS[limit]}. At 65535 the login crashes. ${INSTEAD}`;
}

const run = promisify(execFile);

async function countSurfaces(): Promise<number | undefined> {
  try {
    const { stdout } = await run("/usr/sbin/ioclasscount", ["IOSurface"], {
      timeout: 3_000,
      killSignal: "SIGKILL",
    });
    const count = /IOSurface = (\d+)/.exec(stdout)?.[1];
    return count === undefined ? undefined : Number(count);
  } catch {
    return undefined;
  }
}

/**
 * Throws if WebKit may not begin. Else it gives a function to call before the first test: from then
 * on it looks every second, in the process of the runner, whatever the tests do.
 */
export async function limitWebkit(count = countSurfaces): Promise<() => void> {
  const reason = reasonToStop(await count(), "toStart");
  // Without the stack: the reason is all there is to read.
  if (reason) throw Object.assign(new Error(reason), { stack: reason });

  return async function watch() {
    const stop = reasonToStop(await count(), "inRun");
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
