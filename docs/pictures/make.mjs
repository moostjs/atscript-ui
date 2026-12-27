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
import { layOut, marginsOf, readPage, SHADOW, svgOf } from "./marks.mjs";
import { pictures } from "./pictures.mjs";
import { writeTypes } from "./write-types.mjs";

const here = fileURLToPath(new URL(".", import.meta.url));
const out = join(here, "../public/pictures");
const sizesFile = join(here, "sizes.json");

const { values, positionals: asked } = parseArgs({
  allowPositionals: true,
  // `sheet`: all pictures side by side, to compare them.
  options: { check: { type: "boolean", default: false }, sheet: { type: "string" } },
});
const names = Object.keys(pictures);
const unknown = asked.filter((name) => !names.includes(name));
if (unknown.length) throw new Error(`No picture ${unknown.join(", ")}, only ${names.join(", ")}`);

/**
 * As wide as the text of a docs page, and as the text on a phone: no picture is made smaller.
 * `room`: what the page has at its sides, which is not on the picture.
 */
const FORMS = [
  { form: "", key: "wide", width: 688, height: 2600, room: 20 },
  { form: "-phone", key: "phone", width: 342, height: 2600, room: 12 },
];
const MODES = ["", "-dark"];
/** So many pixels may differ before a picture is out of date: less than a small icon has. */
const TOLERANCE = 100;

process.env.TZ = "UTC";
process.env.LOG_LEVEL ??= "error";
writeTypes();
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
  const all = Object.values(pictures);
  for (const page of new Set(all.map((picture) => picture.page)))
    await warmUp(all.find((picture) => picture.page === page));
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

async function open({ page, props = {} }, window, { width, room }, mode) {
  const context = await browser.newContext({
    viewport: window,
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
  tab.setDefaultTimeout(20_000);
  tab.setDefaultNavigationTimeout(90_000);
  await tab.clock.setFixedTime(new Date(`${TODAY}T10:00:00Z`));
  const query = new URLSearchParams({
    page,
    props: JSON.stringify(props),
    width: width + 2 * room,
    room,
    ...(mode && { dark: "" }),
  });
  await tab.goto(`${origin}?${query}`);
  await settled(tab);
  return { tab, failures, close: () => context.close() };
}

async function warmUp(picture) {
  const { tab, close } = await open(picture, { width: 1000, height: 1000 }, FORMS[0], "");
  await tab.waitForTimeout(1500);
  await close();
}

/** Nothing loads any more, the fonts are there, and what was drawn stays as it is. */
async function settled(tab) {
  // The first page after a change of the shop is built anew.
  await tab.waitForLoadState("networkidle", { timeout: 90_000 });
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
  const isPhone = form.key === "phone";
  const picture = { ...pictures[name], ...(isPhone && pictures[name].phone) };
  if (isPhone) picture.marks = picture.marks?.map((mark) => ({ ...mark, ...mark.phone }));
  const steps = picture.steps ?? [picture];
  const columns = isPhone ? 1 : (picture.columns ?? 1);
  // A step has its number at the left.
  const margins = marginsOf(
    picture.steps ? [{ from: "left" }] : (picture.marks ?? []),
    form.key,
    picture.margin,
  );
  const width = Math.floor(form.width / columns) - margins.left - margins.right;
  // The components take their form for a desktop or for a phone by the width of the window.
  const least = isPhone && !picture.desktop ? 0 : 640;
  const pages = [];
  try {
    const shots = [];
    for (const step of steps) {
      // A step with a page or props of its own begins anew.
      if (!pages.length || step.page || step.props) {
        const content = { ...picture, ...step };
        const window = {
          width: Math.max(content.dialog ? width : width + 2 * form.room, least),
          height: content.height ?? form.height,
        };
        const place = { width, room: form.room };
        pages.push({ ...(await open(content, window, place, mode)), window });
      }
      const { tab, window } = pages.at(-1);
      await step.before?.(tab, { isPhone });
      // The table waits half a second for the next change of a filter.
      if (step.before) await tab.waitForTimeout(600);
      await settled(tab);
      if (!step.pointer) await tab.mouse.move(0, 0);
      if (!step.focus) await tab.evaluate(() => document.activeElement?.blur());
      shots.push(await shoot(tab, step, window));
    }
    const failures = pages.flatMap((page) => page.failures);
    if (failures.length) throw new Error(failures.join("; "));
    return await onSheet(pages.at(-1).tab, shots, { picture, form, columns, margins, mode });
  } catch (error) {
    const path = join(tmpdir(), `${name}${form.form}${mode}.png`);
    const last = pages.at(-1);
    await last?.tab.screenshot({ path });
    const all = [error.message, ...(last?.failures ?? [])].join("\n");
    throw new Error(`${all}\nWhat the page showed: ${path}`, { cause: error });
  } finally {
    for (const { close } of pages) await close();
  }
}

/** The part of the page in `crop`, and where its marks and its texts are. */
async function shoot(tab, { crop, marks = [], frame }, window) {
  await sameDates(tab);
  const targets = [crop(tab)].flat();
  const part = union(await Promise.all(targets.map((target) => boxOf(target))));
  const box = {
    x: Math.floor(part.x),
    y: Math.floor(part.y),
    width: Math.ceil(part.width),
    height: Math.ceil(part.height),
  };
  if (box.y < 0 || box.y + box.height > window.height)
    throw new Error(`it goes from ${box.y} to ${box.y + box.height}, out of the window`);
  const found = [];
  for (const { at, text, inside, ...mark } of marks) {
    const around = await Promise.all([at(tab)].flat().map((target) => boxOf(target, text)));
    found.push({ ...mark, rect: union(around), inside: inside && (await boxOf(inside(tab))) });
  }
  const list = await tab.evaluateHandle(
    (all) => all,
    await Promise.all(targets.map((target) => target.elementHandle())),
  );
  const seen = await list.evaluate(readPage);
  // Drawn anew as a whole: what was drawn in parts, as it loaded, can be half a pixel off.
  await tab.evaluate(() => {
    document.documentElement.style.display = "none";
    void document.body.offsetHeight;
    document.documentElement.style.display = "";
  });
  // With the shadow of a dialog, as far as the window goes.
  const left = Math.min(SHADOW, box.x);
  const top = Math.min(SHADOW, box.y);
  const clip = {
    x: box.x - left,
    y: box.y - top,
    width: Math.min(window.width, box.x + box.width + SHADOW) - box.x + left,
    height: Math.min(window.height, box.y + box.height + SHADOW) - box.y + top,
  };
  const png = await tab.screenshot({ clip });
  // The next step needs the whole page.
  await list.evaluate((all) => {
    for (const each of [document.body, ...all]) each.style.visibility = "";
  });
  return { png, box, clip, marks: found, hasFrame: frame !== false, ...seen };
}

/** Puts the parts of the page on a sheet with a margin, and draws the marks there. */
async function onSheet(tab, shots, { picture, form, columns, margins, mode }) {
  const cell = form.width / columns;
  const images = [];
  const placed = [];
  let y = margins.top;
  for (let row = 0; row < shots.length; row += columns) {
    const inRow = shots.slice(row, row + columns);
    for (const [column, { png, box, clip, marks, hasFrame, covered, frames }] of inRow.entries()) {
      // What is narrower stands in the middle.
      const spare = cell - margins.left - margins.right - box.width;
      // Where no number stands at the side, a menu may use the margin.
      const isTight = margins.numbered || spare < 4 - margins.left - margins.right;
      if (spare < -1 && isTight)
        throw new Error(`${box.width} px are ${-spare} px too wide for the picture`);
      const to = { x: Math.round(column * cell + margins.left + spare / 2), y };
      const moved = (rect) => ({ ...rect, x: rect.x - box.x + to.x, y: rect.y - box.y + to.y });
      const place = { ...to, width: box.width, height: box.height };
      const at = `left:${to.x + clip.x - box.x}px;top:${to.y + clip.y - box.y}px`;
      images.push(
        `<img style="${at}" width="${clip.width}" height="${clip.height}" ` +
          `src="data:image/png;base64,${png.toString("base64")}" />`,
      );
      // The screen of a phone has no frame of its own.
      if (picture.dialog && hasFrame && form.key === "phone")
        images.push(
          `<i style="left:${to.x}px;top:${to.y}px;width:${box.width}px;height:${box.height}px"></i>`,
        );
      if (picture.steps) {
        const [step] = layOut({
          marks: [{ from: "left", rect: { ...place, height: Math.min(36, box.height) } }],
          box: place,
          covered: [],
          frames: [],
          form: form.key,
        });
        placed.push({ ...step, number: row + column + 1, line: [step, step] });
      } else {
        const onIt = {
          box: place,
          marks: marks.map((mark) => ({
            ...mark,
            rect: moved(mark.rect),
            inside: mark.inside && moved(mark.inside),
          })),
          covered: covered.map((each) => ({ ...each, rect: moved(each.rect) })),
          frames: frames.map(moved),
          form: form.key,
        };
        placed.push(...layOut(onIt));
      }
    }
    y += Math.max(...inRow.map(({ box }) => box.height)) + margins.bottom;
    if (row + columns < shots.length) y += margins.top;
  }
  const size = { width: form.width, height: Math.ceil(y) };
  await tab.setViewportSize(size);
  await tab.evaluate(
    (html) => {
      document.body.innerHTML = html;
      return Promise.all([...document.images].map((image) => image.decode()));
    },
    `<style>
      body { visibility: visible !important; background: Canvas; overflow: hidden }
      img, i { position: absolute; max-width: none }
      i { border: 1px solid color-mix(in srgb, CanvasText 18%, Canvas); border-radius: 12px }
    </style>${images.join("")}${svgOf(placed, size, mode !== "")}`,
  );
  return { png: await tab.screenshot({ clip: { x: 0, y: 0, ...size } }), ...size };
}

/** A browser writes its date inputs as its system does. Here they are always those of the United States. */
async function sameDates(tab) {
  const devtools = await tab.context().newCDPSession(tab);
  const { root } = await devtools.send("DOM.getDocument", { depth: -1, pierce: true });
  const inputs = [];
  const walk = (node) => {
    if (node.attributes?.includes("-webkit-datetime-edit-fields-wrapper"))
      inputs.push(node.backendNodeId);
    for (const child of [...(node.shadowRoots ?? []), ...(node.children ?? [])]) walk(child);
  };
  walk(root);
  for (const backendNodeId of inputs) {
    const { object } = await devtools.send("DOM.resolveNode", { backendNodeId });
    const { exceptionDetails: problem } = await devtools.send("Runtime.callFunctionOn", {
      objectId: object.objectId,
      functionDeclaration: writeDate.toString(),
    });
    if (problem) throw new Error(`date input: ${problem.exception?.description}`);
  }
  // The session ends with its page: to detach it would bring back the network of a page that is offline.
}

/** Runs in the browser, on the inner element of a date input. */
function writeDate() {
  const wrapper = this;
  const input = wrapper.getRootNode().host;
  const isEmpty = !input.value;
  const text = isEmpty ? "yyyy-mm-ddT--:--" : input.value;
  const [year, month, day] = text.split(/[-T]/);
  const [hours, minutes] = input.type === "date" ? [] : text.split("T")[1].split(":");
  const part = (name, text) => {
    const field = [...wrapper.children].find(
      (each) => each.getAttribute("pseudo") === `-webkit-datetime-edit-${name}-field`,
    );
    field.textContent = text;
    return field;
  };
  const parts = [part("month", month), "/", part("day", day), "/", part("year", year)];
  if (hours) {
    const hour = isEmpty ? hours : String(hours % 12 || 12).padStart(2, "0");
    const half = isEmpty ? "--" : hours < 12 ? "AM" : "PM";
    parts.push(",\u00a0", part("hour", hour), ":", part("minute", minutes), `\u00a0${half}`);
  }
  wrapper.replaceChildren(...parts);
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
        const texts = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
        // What only a screen reader reads is not to be seen.
        const isText = () =>
          texts.currentNode.data.trim() && !texts.currentNode.parentElement.closest(".as-sr-only");
        const range = document.createRange();
        range.setStart(element, element.childNodes.length);
        let isFirst = true;
        while (texts.nextNode())
          if (isText()) {
            if (isFirst) range.setStart(texts.currentNode, 0);
            range.setEndAfter(texts.currentNode);
            isFirst = false;
          }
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

/** All pictures side by side, light and dark, wide and phone, on as many sheets as they need. */
async function contactSheet(file) {
  const tab = await (
    await browser.newContext({ viewport: { width: 2240, height: 1000 } })
  ).newPage();
  const sheets = [];
  let left = 0;
  for (const name of names) {
    const height = Math.max(sizes[name].wide[1], sizes[name].phone[1]) + 60;
    if (height > left) {
      sheets.push([]);
      left = 6000;
    }
    left -= height;
    const images = MODES.flatMap((mode) =>
      FORMS.map(({ form, key }) => imageOf(name, key, form, mode)),
    );
    sheets.at(-1).push(`<h2>${name}</h2><div>${images.join("")}</div>`);
  }
  for (const [index, rows] of sheets.entries()) {
    await tab.setContent(`<style>
      body { margin: 32px; font: 16px sans-serif; background: #8a879c }
      h2 { margin: 32px 0 8px; font-size: 18px }
      div { display: flex; gap: 24px; align-items: flex-start }
      img { border-radius: 12px }
    </style>${rows.join("")}`);
    await tab.evaluate(() => Promise.all([...document.images].map((each) => each.decode())));
    const path = file.replace(/(\.\w+)$/, `-${index + 1}$1`);
    await tab.screenshot({ path, fullPage: true });
  }
}
