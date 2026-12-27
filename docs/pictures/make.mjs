// Makes the pictures of the docs: `pnpm docs:pictures [name …]`, after `pnpm build`.
// With `--check` it writes nothing and says which picture is out of date.
// What is on them stands in `pictures.mjs`. How to add one: `docs/README.md`.
import { globSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { chromium } from "@playwright/test";
import { createServer } from "vite";
import { drawMarks, STYLE } from "./marks.mjs";
import { pictures } from "./pictures.mjs";

const here = fileURLToPath(new URL(".", import.meta.url));
const out = join(here, "../public/pictures");
const sizesFile = join(here, "sizes.json");

const { values, positionals: asked } = parseArgs({
  allowPositionals: true,
  // `sheet`: a page with all pictures side by side, to compare them.
  options: { check: { type: "boolean", default: false }, sheet: { type: "string" } },
});
const names = Object.keys(pictures);
const unknown = asked.filter((name) => !names.includes(name));
if (unknown.length) throw new Error(`No picture ${unknown.join(", ")}, only ${names.join(", ")}`);

/** As wide as the text of a docs page, and as the text on a phone: no picture is made smaller. */
const FORMS = [
  { form: "", key: "wide", width: 688, window: { width: 688, height: 1000 } },
  { form: "-phone", key: "phone", width: 342, window: { width: 342, height: 1000 } },
];
/** Around a step, and for its number. */
const STEP_ROOM = 66;
/** The page has this much room at its sides. */
const PAGE_ROOM = 20;
const MODES = ["", "-dark"];
/** So many pixels may differ before a picture is out of date: less than a small icon has. */
const TOLERANCE = 100;

process.env.TZ = "UTC";
process.env.LOG_LEVEL ??= "error";
const server = await createServer({
  configFile: join(here, "vite.config.ts"),
  logLevel: "error",
  server: { port: 4870 },
});
await server.listen();
const origin = server.resolvedUrls.local[0];
const { TODAY } = await server.ssrLoadModule("/server/data.ts");
const browser = await chromium.launch();

const started = Date.now();
const sizes = JSON.parse(readFileSync(sizesFile, "utf8"));
const outdated = [];
const failed = [];
let bytes = 0;
try {
  // Vite finds the styles of a page as it opens: the second time they are all there.
  for (const page of new Set(Object.values(pictures).map((picture) => picture.page)))
    await warmUp({ page });
  const encoder = await (await browser.newContext()).newPage();
  for (const name of asked.length ? asked : names) {
    const size = {};
    const shots = await Promise.all(
      FORMS.flatMap((form) =>
        MODES.map(async (mode) => {
          const file = `${name}${form.form}${mode}.webp`;
          try {
            return { file, form, ...(await take(name, form, mode)) };
          } catch (error) {
            failed.push(`${file}: ${error.message}`);
            return undefined;
          }
        }),
      ),
    );
    for (const shot of shots.filter(Boolean)) {
      size[shot.form.key] = [shot.width, shot.height];
      const webp = await encode(encoder, shot.png);
      bytes += webp.length;
      await keep(encoder, shot.file, webp);
    }
    if (!size.wide || !size.phone) continue;
    if (values.check && JSON.stringify(sizes[name]) !== JSON.stringify(size)) outdated.push(name);
    sizes[name] = size;
    console.log(`${name}  ${size.wide.join(" × ")}, phone ${size.phone.join(" × ")}`);
  }
  if (!values.check) {
    const lines = names
      .filter((name) => sizes[name])
      .map((name) => {
        const [wide, phone] = [sizes[name].wide, sizes[name].phone].map((size) => size.join(", "));
        return `  "${name}": { "wide": [${wide}], "phone": [${phone}] }`;
      });
    writeFileSync(sizesFile, `{\n${lines.join(",\n")}\n}\n`);
    for (const file of globSync("*.webp", { cwd: out }))
      if (!names.includes(basename(file, ".webp").replace(/(-phone)?(-dark)?$/, "")))
        rmSync(join(out, file));
  }
  if (values.sheet && !failed.length) await contactSheet(values.sheet);
} finally {
  await browser.close();
  await server.close();
}
const seconds = Math.round((Date.now() - started) / 1000);
console.log(`${Math.round(bytes / 1024)} KB in ${seconds} s`);
if (outdated.length) {
  console.log(`Out of date: ${[...new Set(outdated)].join(", ")}`);
  console.log("Make them again with `pnpm docs:pictures <name>`, and look at them.");
}
if (failed.length) console.error(`\nNot made:\n\n${failed.join("\n\n")}`);
process.exit(outdated.length || failed.length ? 1 : 0);

// ── One picture ─────────────────────────────────────────────

async function open({ page, props = {} }, form, mode) {
  const context = await browser.newContext({
    viewport: form.window,
    deviceScaleFactor: 2,
    locale: "en-US",
    timezoneId: "UTC",
    colorScheme: mode ? "dark" : "light",
    reducedMotion: "reduce",
  });
  const tab = await context.newPage();
  const failures = [];
  tab.on("pageerror", (error) => {
    // Not an error: what grew in this frame is measured in the next one.
    if (!error.message.startsWith("ResizeObserver loop")) failures.push(error.message);
  });
  tab.on("response", (response) => {
    if (response.status() >= 400) failures.push(`${response.status()} ${response.url()}`);
  });
  tab.setDefaultTimeout(10_000);
  await tab.clock.setFixedTime(new Date(`${TODAY}T10:00:00Z`));
  await tab.goto(
    `${origin}?page=${page}&props=${encodeURIComponent(JSON.stringify(props))}${mode && "&dark"}`,
  );
  const width = form.step ? form.step + 2 * PAGE_ROOM : form.width;
  await tab.addStyleTag({ content: `:root { --picture-width: ${width}px } ${STYLE}` });
  await settled(tab);
  return { tab, failures, close: () => context.close() };
}

async function warmUp(page) {
  const { tab, close } = await open(page, FORMS[0], "");
  await tab.waitForTimeout(1500);
  await close();
}

/** Nothing loads any more, the fonts are there, and what was drawn stays as it is. */
async function settled(tab) {
  await tab.waitForLoadState("networkidle");
  await tab.waitForFunction(() => !document.querySelector("[aria-busy=true]"));
  await tab.evaluate(async () => {
    await document.fonts.ready;
    let before;
    for (let same = 0; same < 6;) {
      await new Promise((done) => requestAnimationFrame(done));
      const now = document.body.innerHTML;
      same = now === before ? same + 1 : 0;
      before = now;
    }
  });
}

async function take(name, form, mode) {
  const phone = form.key === "phone";
  const picture = { ...pictures[name], ...(phone && pictures[name].phone) };
  if (picture.window) form = { ...form, window: picture.window };
  const columns = phone ? 1 : (picture.columns ?? 1);
  // A step stands beside its number.
  if (picture.steps) form = { ...form, step: Math.floor(form.width / columns) - STEP_ROOM };
  const { tab, failures, close } = await open(picture, form, mode);
  try {
    const steps = picture.steps ?? [picture];
    const shots = [];
    for (const step of steps) {
      await step.before?.(tab, { phone });
      // The table waits half a second for the next change of a filter.
      if (step.before) await tab.waitForTimeout(600);
      await settled(tab);
      if (!step.pointer) await tab.mouse.move(0, 0);
      if (!step.focus) await tab.evaluate(() => document.activeElement?.blur());
      shots.push(await shoot(tab, step, form));
    }
    if (failures.length) throw new Error(failures.join("; "));
    return picture.steps ? await compose(tab, shots, form, columns) : shots[0];
  } catch (error) {
    const path = join(tmpdir(), `${name}${form.form}${mode}.png`);
    await tab.screenshot({ path });
    const all = [error.message, ...failures].join("\n");
    throw new Error(`${all}\nWhat the page showed: ${path}`, { cause: error });
  } finally {
    await close();
  }
}

/** The part of the page around `crop`, with its marks. */
async function shoot(tab, { crop, marks = [], pad = 16, dialog, popup }, form) {
  if (dialog) await tab.evaluate(() => document.documentElement.classList.add("only-dialog"));
  if (form.step) pad = 0;
  const boxes = [];
  for (const target of [crop(tab)].flat()) boxes.push(await boxOf(target));
  const found = [];
  for (const [index, { at, text, ...mark }] of marks.entries()) {
    const around = [];
    for (const target of [at(tab)].flat()) around.push(await boxOf(target, text));
    found.push({ number: index + 1, ...mark, box: union(around) });
  }
  const inside = union(boxes);
  // Always as wide as all others, so that the text on the pictures has one size.
  const width = form.step ?? form.width;
  const clip = {
    x: Math.round((form.window.width - width) / 2),
    y: Math.floor(inside.y - pad),
    width,
    height: Math.ceil(inside.height + 2 * pad),
  };
  if (inside.x < clip.x - 1 || inside.x + inside.width > clip.x + width + 1)
    throw new Error(`${inside.width} px at ${inside.x} do not fit into a picture of ${width} px`);
  if (clip.y < 0 || clip.y + clip.height > form.window.height)
    throw new Error(`it goes from ${clip.y} to ${clip.y + clip.height}, out of the window`);
  const problem = await tab.evaluate(drawMarks, {
    marks: found,
    clip,
    inside: !dialog && inside,
    popup,
  });
  if (problem) throw new Error(problem);
  // Drawn anew as a whole: what was drawn in parts, as it loaded, can be half a pixel off.
  await tab.evaluate(() => {
    document.documentElement.style.display = "none";
    void document.body.offsetHeight;
    document.documentElement.style.display = "";
  });
  const png = await tab.screenshot({ clip });
  await tab.evaluate(() => document.querySelector("#marks")?.remove());
  return { png, width: clip.width, height: clip.height };
}

/** Where an element is; with `text` its text alone. */
async function boxOf(target, text) {
  const count = await target.count();
  if (count !== 1) {
    await target.first().waitFor({ state: "visible" });
    throw new Error(`${count} elements for ${target}`);
  }
  const box = text
    ? await target.evaluate((element) => {
        const range = document.createRange();
        range.selectNodeContents(element);
        return range.getBoundingClientRect().toJSON();
      })
    : await target.boundingBox();
  if (!box?.width) throw new Error(`nothing to see of ${target}`);
  return box;
}

function union(boxes) {
  const x = Math.min(...boxes.map((box) => box.x));
  const y = Math.min(...boxes.map((box) => box.y));
  const right = Math.max(...boxes.map((box) => box.x + box.width));
  const bottom = Math.max(...boxes.map((box) => box.y + box.height));
  return { x, y, width: right - x, height: bottom - y };
}

/** The steps, each beside its number. */
async function compose(tab, shots, form, columns) {
  const steps = shots.map(
    ({ png, width, height }, index) =>
      `<div class="step"><b class="mark">${index + 1}</b><img width="${width}" height="${height}" ` +
      `src="data:image/png;base64,${png.toString("base64")}" /></div>`,
  );
  await tab.evaluate(
    ([html, style]) => {
      document.body.innerHTML = `<div id="steps" style="${style}">${html}</div>`;
      return Promise.all([...document.images].map((image) => image.decode()));
    },
    [steps.join(""), `width:${form.width}px;grid-template-columns:repeat(${columns},1fr)`],
  );
  const height = Math.ceil((await boxOf(tab.locator("#steps"))).height);
  const clip = { x: 0, y: 0, width: form.width, height };
  return { png: await tab.screenshot({ clip }), width: form.width, height };
}

// ── Files ───────────────────────────────────────────────────

/** The smaller of the two: without loss, or with one that nobody sees. */
async function encode(encoder, png) {
  const base64 = await encoder.evaluate(async (source) => {
    const image = new Image();
    image.src = `data:image/png;base64,${source}`;
    await image.decode();
    const canvas = new OffscreenCanvas(image.width, image.height);
    canvas.getContext("2d").drawImage(image, 0, 0);
    const files = await Promise.all(
      [1, 0.86].map((quality) => canvas.convertToBlob({ type: "image/webp", quality })),
    );
    files.sort((a, b) => a.size - b.size);
    const data = new Uint8Array(await files[0].arrayBuffer());
    let text = "";
    for (const byte of data) text += String.fromCharCode(byte);
    return btoa(text);
  }, png.toString("base64"));
  return Buffer.from(base64, "base64");
}

async function keep(encoder, file, webp) {
  const path = join(out, file);
  let old;
  try {
    old = readFileSync(path);
  } catch {}
  const isSame = old?.equals(webp);
  if (values.check) {
    if (!isSame && (!old || (await differing(encoder, old, webp)) > TOLERANCE))
      outdated.push(basename(file, ".webp").replace(/(-phone)?(-dark)?$/, ""));
  } else if (!isSame) {
    mkdirSync(out, { recursive: true });
    writeFileSync(path, webp);
  }
}

/** The number of pixels that differ by more than an eye may miss. */
function differing(encoder, a, b) {
  return encoder.evaluate(
    async (files) => {
      const [one, two] = await Promise.all(
        files.map(async (file) => {
          const image = new Image();
          image.src = `data:image/webp;base64,${file}`;
          await image.decode();
          const canvas = new OffscreenCanvas(image.width, image.height);
          const context = canvas.getContext("2d");
          context.drawImage(image, 0, 0);
          return context.getImageData(0, 0, image.width, image.height);
        }),
      );
      if (one.width !== two.width || one.height !== two.height) return Infinity;
      let count = 0;
      for (let i = 0; i < one.data.length; i += 4)
        if ([0, 1, 2].some((c) => Math.abs(one.data[i + c] - two.data[i + c]) > 32)) count++;
      return count;
    },
    [a.toString("base64"), b.toString("base64")],
  );
}

function imageOf(name, key, form, mode) {
  const data = readFileSync(join(out, `${name}${form}${mode}.webp`)).toString("base64");
  const [width, height] = sizes[name][key];
  return `<img width="${width}" height="${height}" src="data:image/webp;base64,${data}" />`;
}

/** All pictures on one page: light and dark, wide and phone. */
async function contactSheet(file) {
  const tab = await (
    await browser.newContext({ viewport: { width: 2240, height: 1000 } })
  ).newPage();
  const rows = names.map(
    (name) =>
      `<h2>${name}</h2><div>${MODES.map((mode) =>
        FORMS.map(({ form, key }) => imageOf(name, key, form, mode)).join(""),
      ).join("")}</div>`,
  );
  await tab.setContent(`<style>
    body { margin: 32px; font: 16px sans-serif; background: #8a879c }
    h2 { margin: 32px 0 8px; font-size: 18px }
    div { display: flex; gap: 24px; align-items: flex-start }
    img { border-radius: 12px }
  </style>${rows.join("")}`);
  await tab.evaluate(() => Promise.all([...document.images].map((each) => each.decode())));
  await tab.screenshot({ path: file, fullPage: true });
}
