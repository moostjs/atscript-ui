#!/usr/bin/env node
/**
 * ui-bench runner: builds the bench app, serves `dist`, drives Chromium
 * (Playwright) through every scenario, prints a markdown table and writes
 * `.results/<label>.json`.
 *
 *   node scripts/run.mjs [--label name] [--only a,b] [--warmup 2] [--iterations 10]
 *                        [--throttle 4] [--no-build]
 *   node scripts/run.mjs --compare <a.json|label> <b.json|label>
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const PKG_DIR = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const RESULTS_DIR = path.join(PKG_DIR, ".results");
// `ScriptDuration` counts the script a task starts, not the microtasks after
// it — where Vue renders. `TaskOtherDuration` (= Task − Script − Layout −
// RecalcStyle) carries that microtask JS, plus paint and GC.
const CDP_KEYS = [
  "ScriptDuration",
  "LayoutDuration",
  "RecalcStyleDuration",
  "TaskDuration",
  "TaskOtherDuration",
];
const VIEWPORT = { width: 1280, height: 800 };
const LOAD_WARN = 4;

// ── Args ───────────────────────────────────────────────────────────────────

function parseArgs(argv) {
  const opts = { warmup: 2, iterations: 10, throttle: 4, build: true };
  const args = argv.filter((a) => a !== "--");
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    const value = () => {
      const v = args[++i];
      if (v === undefined) throw new Error(`${a} needs a value`);
      return v;
    };
    if (a === "--label") opts.label = value();
    else if (a === "--only") opts.only = value().split(",").filter(Boolean);
    else if (a === "--warmup") opts.warmup = Number(value());
    else if (a === "--iterations") opts.iterations = Number(value());
    else if (a === "--throttle") opts.throttle = Number(value());
    else if (a === "--no-build") opts.build = false;
    else if (a === "--compare") opts.compare = [value(), value()];
    else throw new Error(`unknown argument: ${a}`);
  }
  return opts;
}

// ── Stats ──────────────────────────────────────────────────────────────────

function stats(values) {
  const s = values.filter((v) => Number.isFinite(v)).toSorted((a, b) => a - b);
  const n = s.length;
  const q = (p) => {
    if (n === 0) return NaN;
    const i = (n - 1) * p;
    const lo = Math.floor(i);
    const hi = Math.ceil(i);
    return s[lo] + (s[hi] - s[lo]) * (i - lo);
  };
  const mean = n ? s.reduce((a, b) => a + b, 0) / n : NaN;
  const stdev = n > 1 ? Math.sqrt(s.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1)) : 0;
  return { n, median: q(0.5), p90: q(0.9), mean, stdev, min: s[0], max: s[n - 1] };
}

// ── Labels for the table ───────────────────────────────────────────────────

const MS_LABELS = {
  "mount.dom": "mount → content in DOM (ms)",
  "mount.paint": "mount → painted (ms)",
};
/** The count metrics the table shows (whole numbers), with their labels. */
const COUNT_LABELS = {
  "mount.instances": "instances alive after mount",
  "mount.created": "instances created by mount",
  "mount.domNodes": "DOM nodes after mount",
  "mount.rows": "table rows in DOM",
  "steps.created": "instances created in steps",
};

function metricLabel(key) {
  const fixed = MS_LABELS[key] ?? COUNT_LABELS[key];
  if (fixed) return fixed;
  const cdp = key.match(/^(mount|steps)\.cdp\.(\w+)$/);
  if (cdp) return `${cdp[1]} CDP ${cdp[2]} (ms)`;
  const step = key.match(/^step\.(\w+)\.(patch|paint)$/);
  if (step) return `${step[1]} step → ${step[2] === "patch" ? "DOM" : "painted"} (ms)`;
  return key;
}

/** The metrics a scenario's table rows show, in order. */
function primaryKeys(result) {
  const keys = Object.keys(result.metrics);
  const steps = keys.filter((k) => k.startsWith("step."));
  if (steps.length === 0) {
    return [
      "mount.paint",
      "mount.dom",
      ...CDP_KEYS.map((k) => `mount.cdp.${k}`),
      "mount.instances",
      "mount.created",
      "mount.domNodes",
      ...(result.metrics["mount.rows"]?.median > 0 ? ["mount.rows"] : []),
    ];
  }
  return [
    ...steps.filter((k) => k.endsWith(".paint")).flatMap((k) => [k, k.replace(/paint$/, "patch")]),
    ...CDP_KEYS.map((k) => `steps.cdp.${k}`),
    "steps.created",
  ];
}

const fmt = (v, key) => {
  if (!Number.isFinite(v)) return "–";
  if (Object.hasOwn(COUNT_LABELS, key)) return String(Math.round(v));
  return v.toFixed(Math.abs(v) < 10 ? 2 : 1);
};

// ── Build + serve ──────────────────────────────────────────────────────────

async function buildApp() {
  const { build } = await import("vite");
  process.stderr.write("[bench] vite build…\n");
  await build({ root: PKG_DIR, logLevel: "warn" });
}

async function serveDist() {
  const { default: sirv } = await import("sirv");
  const dist = path.join(PKG_DIR, "dist");
  if (!fs.existsSync(path.join(dist, "index.html"))) {
    throw new Error("dist/index.html missing — run without --no-build");
  }
  // Cross-origin isolation lifts `performance.now()` from 100 µs to 5 µs
  // resolution — sub-millisecond steps need it.
  const serve = sirv(dist, {
    setHeaders: (res) => {
      res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
      res.setHeader("Cross-Origin-Embedder-Policy", "require-corp");
    },
  });
  const server = http.createServer((req, res) =>
    serve(req, res, () => {
      res.statusCode = 404;
      res.end();
    }),
  );
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  return { server, url: `http://127.0.0.1:${port}` };
}

// ── One iteration: a fresh context + page ─────────────────────────────────

async function cdpMetrics(cdp) {
  const { metrics } = await cdp.send("Performance.getMetrics");
  return Object.fromEntries(metrics.map((m) => [m.name, m.value]));
}

function cdpDelta(before, after) {
  // Durations are reported in seconds.
  return Object.fromEntries(CDP_KEYS.map((k) => [k, (after[k] - before[k]) * 1000]));
}

async function runIteration(browser, baseUrl, scenario, throttle) {
  const context = await browser.newContext({
    viewport: VIEWPORT,
    deviceScaleFactor: 1,
    locale: "en-US",
    timezoneId: "UTC",
  });
  try {
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    page.on("console", (m) => {
      if (m.type() === "error" || m.type() === "warning")
        errors.push(`console.${m.type()}: ${m.text()}`);
    });
    page.on("response", (r) => {
      if (r.status() >= 400) errors.push(`HTTP ${r.status()} ${r.url()}`);
    });
    await page.goto(`${baseUrl}/?s=${scenario}`, { waitUntil: "load" });
    await page.waitForFunction(() => window.__bench !== undefined);
    const { isolated, hasSteps } = await page.evaluate(() => ({
      isolated: self.crossOriginIsolated,
      hasSteps: window.__bench.hasSteps,
    }));
    if (!isolated) {
      throw new Error("page is not cross-origin isolated (timer resolution would be 100 µs)");
    }

    const cdp = await context.newCDPSession(page);
    await cdp.send("Performance.enable");
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: throttle });

    await cdp.send("HeapProfiler.collectGarbage");
    const m0 = await cdpMetrics(cdp);
    const mount = await page.evaluate(() => window.__bench.mount());
    const m1 = await cdpMetrics(cdp);

    let run = null;
    let stepsCdp = null;
    if (hasSteps) {
      await cdp.send("HeapProfiler.collectGarbage");
      const s0 = await cdpMetrics(cdp);
      run = await page.evaluate(() => window.__bench.run());
      const s1 = await cdpMetrics(cdp);
      stepsCdp = cdpDelta(s0, s1);
    }
    if (errors.length) throw new Error(`page errors in ${scenario}:\n  ${errors.join("\n  ")}`);
    return { mount, mountCdp: cdpDelta(m0, m1), run, stepsCdp };
  } finally {
    await context.close();
  }
}

/** Folds the measured iterations of one scenario into metrics + counts. */
function summarize(iterations) {
  const series = {};
  const push = (key, v) => (series[key] ??= []).push(v);
  for (const it of iterations) {
    push("mount.dom", it.mount.dom);
    push("mount.paint", it.mount.paint);
    push("mount.instances", it.mount.instances.total);
    push("mount.created", it.mount.created.total);
    push("mount.domNodes", it.mount.domNodes);
    push("mount.rows", it.mount.rows);
    for (const [k, v] of Object.entries(it.mountCdp)) push(`mount.cdp.${k}`, v);
    if (it.run) {
      // Steps pool across iterations: 10 iterations × 40 steps = 400 samples.
      for (const [group, steps] of Object.entries(it.run.steps)) {
        for (const s of steps) {
          push(`step.${group}.patch`, s.patch);
          push(`step.${group}.paint`, s.paint);
        }
      }
      push("steps.created", it.run.created.total);
      push("steps.live", it.run.live.total);
      push("steps.domNodes", it.run.domNodes);
      for (const [k, v] of Object.entries(it.stepsCdp)) push(`steps.cdp.${k}`, v);
    }
  }
  const metrics = {};
  for (const [k, v] of Object.entries(series)) {
    metrics[k] = { ...stats(v), samples: v.map((x) => Math.round(x * 1000) / 1000) };
  }
  const last = iterations.at(-1);
  return {
    iterations: iterations.length,
    metrics,
    instancesByName: last.mount.instances.byName,
    mountCreatedByName: last.mount.created.byName,
    createdByName: last.run?.created.byName ?? null,
    stepsPerIteration: last.run
      ? Object.fromEntries(Object.entries(last.run.steps).map(([g, s]) => [g, s.length]))
      : null,
  };
}

// ── Output ─────────────────────────────────────────────────────────────────

function topNames(byName, n) {
  return Object.entries(byName)
    .filter(([, c]) => c > 0)
    .toSorted((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, n);
}

function printRun(result) {
  const { config, env } = result;
  const lines = [
    `## ui-bench — ${result.label}`,
    "",
    `CPU throttle ${config.throttle}×, viewport ${config.viewport.width}×${config.viewport.height}, ` +
      `${config.warmup} warmup + ${config.iterations} measured page loads per scenario; ` +
      `load average ${env.loadavg.start.map((x) => x.toFixed(2)).join(" ")} → ` +
      `${env.loadavg.end.map((x) => x.toFixed(2)).join(" ")}; ${env.commit}${env.dirty ? " (dirty)" : ""}`,
    "",
    "Step timings pool every step of every measured iteration.",
    "",
    "| scenario | metric | median | p90 |",
    "| --- | --- | ---: | ---: |",
  ];
  for (const [name, r] of Object.entries(result.scenarios)) {
    for (const key of primaryKeys(r)) {
      const m = r.metrics[key];
      if (!m) continue;
      lines.push(`| ${name} | ${metricLabel(key)} | ${fmt(m.median, key)} | ${fmt(m.p90, key)} |`);
    }
  }
  for (const [name, r] of Object.entries(result.scenarios)) {
    if (r.stepsPerIteration) continue;
    const ours = Object.entries(r.instancesByName)
      .filter(([n]) => n.startsWith("as-"))
      .reduce((sum, [, c]) => sum + c, 0);
    const total = r.metrics["mount.instances"].median;
    lines.push(
      "",
      `### ${name}: instances alive after mount (top 15 of ${total})`,
      "",
      `atscript-ui components (\`as-*\`): ${ours}; other (reka-ui, scenario root): ${total - ours}`,
      "",
      "| component | count |",
      "| --- | ---: |",
    );
    for (const [n, c] of topNames(r.instancesByName, 15)) lines.push(`| ${n} | ${c} |`);
  }
  process.stdout.write(`${lines.join("\n")}\n`);
}

function pct(a, b) {
  if (!Number.isFinite(a) || !Number.isFinite(b)) return "–";
  if (a === 0) return b === 0 ? "0.0%" : "∞";
  const d = ((b - a) / a) * 100;
  return `${d >= 0 ? "+" : ""}${d.toFixed(1)}%`;
}

function resolveResult(arg) {
  const candidates = [arg, path.join(RESULTS_DIR, arg), path.join(RESULTS_DIR, `${arg}.json`)];
  const file = candidates.find((f) => fs.existsSync(f) && fs.statSync(f).isFile());
  if (!file) throw new Error(`result not found: ${arg}`);
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

function compare(aArg, bArg) {
  const a = resolveResult(aArg);
  const b = resolveResult(bArg);
  const lines = [
    `## ui-bench compare — ${a.label} → ${b.label}`,
    "",
    `Δ = (${b.label} − ${a.label}) / ${a.label}. Negative is faster / fewer.`,
    "",
    "| scenario | metric | A median | B median | Δ median | A p90 | B p90 | Δ p90 |",
    "| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |",
  ];
  for (const [name, ra] of Object.entries(a.scenarios)) {
    const rb = b.scenarios[name];
    if (!rb) continue;
    for (const key of primaryKeys(ra)) {
      const ma = ra.metrics[key];
      const mb = rb.metrics[key];
      if (!ma || !mb) continue;
      lines.push(
        `| ${name} | ${metricLabel(key)} | ${fmt(ma.median, key)} | ${fmt(mb.median, key)} | ` +
          `${pct(ma.median, mb.median)} | ${fmt(ma.p90, key)} | ${fmt(mb.p90, key)} | ${pct(ma.p90, mb.p90)} |`,
      );
    }
  }
  process.stdout.write(`${lines.join("\n")}\n`);
}

// ── Main ───────────────────────────────────────────────────────────────────

/** The app's scenario names (`window.__bench.scenarios`), in run order. */
async function appScenarios(browser, baseUrl) {
  const page = await browser.newPage();
  try {
    await page.goto(baseUrl, { waitUntil: "load" });
    return await page.evaluate(() => window.__bench.scenarios);
  } finally {
    await page.close();
  }
}

function gitState() {
  const git = (...args) =>
    execFileSync("git", args, {
      cwd: PKG_DIR,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  try {
    const dirty = git("status", "--porcelain", "--", "../").split("\n").filter(Boolean);
    return { commit: git("rev-parse", "--short", "HEAD"), dirty };
  } catch {
    return { commit: "unknown", dirty: [] };
  }
}

function warnLoad(when, load) {
  if (load[0] > LOAD_WARN) {
    process.stderr.write(
      `[bench] WARNING: load average ${load[0].toFixed(2)} > ${LOAD_WARN} ${when} — numbers are noisy\n`,
    );
  }
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.compare) {
    compare(...opts.compare);
    return;
  }

  const label = (opts.label ?? `run-${new Date().toISOString().replace(/[:.]/g, "-")}`).replace(
    /[^\w.-]+/g,
    "_",
  );
  const loadStart = os.loadavg();
  warnLoad("at start", loadStart);

  if (opts.build) await buildApp();
  const { server, url } = await serveDist();
  const { chromium } = await import("@playwright/test");
  // Full Chromium in new headless mode (not the headless shell): the same
  // rendering pipeline as a desktop browser.
  const browser = await chromium.launch({ channel: "chromium", headless: true });
  const git = gitState();
  const result = {
    label,
    date: new Date().toISOString(),
    config: {
      throttle: opts.throttle,
      warmup: opts.warmup,
      iterations: opts.iterations,
      viewport: VIEWPORT,
    },
    env: {
      node: process.version,
      browser: browser.version(),
      platform: `${os.platform()} ${os.release()} ${os.arch()}`,
      cpu: os.cpus()[0]?.model ?? "unknown",
      cpus: os.cpus().length,
      loadavg: { start: loadStart, end: null },
      commit: git.commit,
      dirty: git.dirty.length > 0,
      dirtyFiles: git.dirty,
    },
    scenarios: {},
  };

  const total = opts.warmup + opts.iterations;
  const tty = process.stderr.isTTY;
  try {
    const all = await appScenarios(browser, url);
    const unknown = (opts.only ?? []).filter((s) => !all.includes(s));
    if (unknown.length) {
      throw new Error(`unknown scenario: ${unknown.join(", ")} (${all.join(", ")})`);
    }
    for (const scenario of opts.only ?? all) {
      const measured = [];
      if (!tty)
        process.stderr.write(
          `[bench] ${scenario}: ${opts.warmup} warmup + ${opts.iterations} runs\n`,
        );
      for (let i = 0; i < total; i++) {
        const warm = i < opts.warmup;
        if (tty) {
          process.stderr.write(
            `\r[bench] ${scenario} ${warm ? `warmup ${i + 1}/${opts.warmup}` : `run ${i - opts.warmup + 1}/${opts.iterations}`}   `,
          );
        }
        const it = await runIteration(browser, url, scenario, opts.throttle);
        if (!warm) measured.push(it);
      }
      if (tty) process.stderr.write("\n");
      result.scenarios[scenario] = summarize(measured);
    }
  } finally {
    await browser.close();
    server.close();
  }

  result.env.loadavg.end = os.loadavg();
  warnLoad("at end", result.env.loadavg.end);
  fs.mkdirSync(RESULTS_DIR, { recursive: true });
  const file = path.join(RESULTS_DIR, `${label}.json`);
  fs.writeFileSync(file, `${JSON.stringify(result, null, 2)}\n`);
  printRun(result);
  process.stderr.write(`[bench] wrote ${path.relative(process.cwd(), file)}\n`);
}

main().catch((err) => {
  process.stderr.write(`\n[bench] ${err?.stack ?? err}\n`);
  process.exitCode = 1;
});
