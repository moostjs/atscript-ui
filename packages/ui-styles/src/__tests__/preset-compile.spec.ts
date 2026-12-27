import { createGenerator } from "unocss";
import type { StringifiedUtil } from "unocss";
import { beforeAll, describe, expect, it } from "vitest";
import { asPresetVunor, createAsBaseUnoConfig, defaultAsVunorOptions } from "../preset";
import { allShortcuts } from "../shortcuts";

/**
 * Drives a REAL UnoCSS generator through the atscript-ui preset. Everything
 * guarded here looked correct in the shortcut objects and only went wrong once
 * UnoCSS had compiled them — a composed vunor shortcut, an arbitrary value with
 * a nested `var()`, a variant that silently dropped.
 */

type TParsedToken = StringifiedUtil[];

async function parse(token: string): Promise<TParsedToken> {
  const uno = await createGenerator(createAsBaseUnoConfig());
  const utils = await uno.parseToken(token);
  if (!utils) throw new Error(`"${token}" compiled to nothing`);
  return utils as TParsedToken;
}

function parseBody(body: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const decl of body.split(";")) {
    const colon = decl.indexOf(":");
    if (colon > 0) out[decl.slice(0, colon).trim()] = decl.slice(colon + 1).trim();
  }
  return out;
}

/** Effective declarations across every selector the token produced. */
function allDeclarations(utils: TParsedToken): Record<string, string> {
  const out: Record<string, string> = {};
  for (const util of utils) Object.assign(out, parseBody(util[2] || ""));
  return out;
}

describe("btn-square composes inside alias shortcuts (no marker-rule shadow)", () => {
  // Under vunor 0.2.x `btn-square` was an empty-body marker shortcut and the
  // preset registered a `$$noop` RULE of the same name to silence UnoCSS'
  // "unmatched utility" warning. vunor 0.3.0 gives it a real body, so the
  // workaround is gone — shortcuts resolve before rules, so it never actually
  // shadowed the body, but a same-named rule sitting on top of a live vunor
  // shortcut is one UnoCSS resolution-order change away from doing so. These
  // assertions pin the compiled square-button geometry either way.
  it("as-table-actions-more compiles the real btn-square body", async () => {
    const decls = allDeclarations(await parse("as-table-actions-more"));
    expect(decls.width).toBe("var(--v-fingertip)");
    expect(decls.height).toBe("var(--v-fingertip)");
    expect(decls["padding-left"]).toBe("0");
    expect(decls["padding-right"]).toBe("0");
    expect(decls["--btn-label-display"]).toBe("none");
    expect(decls["--btn-icon-fs"]).toBe("1.5em");
  });

  it("registers no btn-square marker rule — vunor 0.3.0 owns the real shortcut", () => {
    const names = asPresetVunor().flatMap((p) => (p.rules ?? []).map((r) => r[0]));
    expect(names).not.toContain("btn-square");
  });

  it("the standalone btn-square token is not a no-op either", async () => {
    const decls = allDeclarations(await parse("btn-square"));
    expect(decls["--btn-label-display"]).toBe("none");
  });
});

describe("dropdown/popover viewport caps", () => {
  it("as-filter-field-dropdown caps width at the overridable --as-dropdown-max-w", async () => {
    const decls = allDeclarations(await parse("as-filter-field-dropdown"));
    // Nested `var()` inside `min()` must survive UnoCSS' arbitrary-value parsing.
    expect(decls["max-width"]).toBe(
      "min(var(--as-dropdown-max-w,64em),var(--reka-popper-available-width,var(--radix-popper-available-width,64em)))",
    );
  });

  // Every panel that composes the shared `popperCapped` recipe (table/_shared).
  it("the popper-capped panels bound their height to the popper space", async () => {
    for (const token of ["as-preset-picker-menu", "as-filters-overflow"]) {
      const decls = allDeclarations(await parse(token));
      expect(decls["max-height"]).toBe(
        "var(--reka-popper-available-height,var(--radix-popper-available-height))",
      );
      expect(decls["overflow-y"]).toBe("auto");
    }
  });

  // The Save-as popover caps and scrolls in two different boxes. When one box
  // does both, the footer it contains rides the scroll out of view on a short
  // viewport and the Cancel/Save pair can only be reached by scrolling.
  it("the save-as popover caps on the root but scrolls in the body", async () => {
    const root = allDeclarations(await parse("as-preset-picker-popover"));
    expect(root["max-height"]).toBe(
      "var(--reka-popper-available-height,var(--radix-popper-available-height))",
    );
    // The shorthand, not `overflow-y` — an `overflow-auto` regression on the
    // root is exactly the bug, and it would not touch the longhand.
    expect(root.overflow).toBe("hidden");
    expect(root.display).toBe("flex");
    expect(root["flex-direction"]).toBe("column");

    const body = allDeclarations(await parse("as-preset-picker-popover-body"));
    expect(body["overflow-y"]).toBe("auto");
    // `min-height: 0` on the body AND on the wrapper between it and the
    // capped root: either one missing and the body stops shrinking, so the
    // footer is pushed past the cap and `overflow: hidden` clips it away.
    expect(body["min-height"]).toBe("0");
    expect(allDeclarations(await parse("as-preset-picker-popover-inner"))["min-height"]).toBe("0");

    // ...and the pinned rows must not be shrunk in its place.
    for (const token of ["as-preset-picker-popover-title", "as-preset-picker-popover-footer"]) {
      expect(allDeclarations(await parse(token))["flex-shrink"]).toBe("0");
    }
  });
});

describe("the filter dropdown's table rows", () => {
  // `as-table` paints the hovered / highlighted / active row `layer-1`, the
  // colour of a vunor 0.5.1+ `popup-card`: in the dropdown the cursor vanished.
  it("highlight layer-3 like the other popups' items; a selected row keeps its tint", async () => {
    const layer3 = await declsAt("layer-3", ".layer-3");
    expect(layer3["background-color"]).toBeDefined();
    const row = ".as-filter-field-dropdown .as-table tbody tr";
    const unselected = ":not(:is([data-state=checked],[aria-selected=true]))";
    for (const state of [":hover", ":is([data-highlighted=''])", ":is(.as-table-row-active)"]) {
      expect(
        await declsAt("as-filter-field-dropdown", `${row}${state}${unselected}`),
        state,
      ).toEqual(layer3);
    }
  });
});

describe("form popups paint layer-1 through vunor's popup-card", () => {
  // vunor 0.5.1 paints `popup-card` `layer-1`, so the popups no longer add it;
  // their highlighted item stays `layer-3`, a step apart from the card.
  it.each([
    ["as-dropdown-menu", "as-dropdown-item", ".as-dropdown-item:hover"],
    ["as-ref-content", "as-ref-item", ".as-ref-item[data-highlighted]"],
    ["as-multi-select-content", "as-multi-select-item", ".as-multi-select-item[data-highlighted]"],
  ])("%s keeps the card colour and a contrasting highlight", async (content, item, highlighted) => {
    // light, and the dark variant
    for (const dark of ["", ".dark $$ "]) {
      const layer1 = (await declsAt("layer-1", `${dark}.layer-1`))["--current-bg"];
      const layer3 = (await declsAt("layer-3", `${dark}.layer-3`))["--current-bg"];
      expect(layer1, dark).toBeDefined();
      expect(layer3, dark).not.toBe(layer1);
      expect((await declsAt(content, `${dark}.${content}`))["--current-bg"], dark).toBe(layer1);
      expect((await declsAt(item, `${dark}${highlighted}`))["--current-bg"], dark).toBe(layer3);
    }
    expect((await declsAt(content, `.${content}`))["box-shadow"]).toBeDefined();
  });
});

describe("the 'Not set' placeholder of a disabled / read-only field is inert", () => {
  const ENABLED = ":not(:disabled,[disabled],[aria-disabled=true],[data-disabled])";
  it.each(["as-no-data", "as-no-data-textarea"])(
    "%s shows the pointer and the hover swap only while enabled",
    async (token) => {
      const all = await rules(token);
      expect(all.find(([sel]) => sel === `.${token}`)?.[1].cursor).toBeUndefined();
      expect(await declsAt(token, `.${token}${ENABLED}`)).toMatchObject({ cursor: "pointer" });
      const hover = all.filter(([sel]) => sel.includes(":hover"));
      expect(hover.length).toBeGreaterThan(0);
      for (const [sel] of hover) expect(sel).toBe(`.${token}${ENABLED}:hover`);
    },
  );
});

describe("open popup triggers", () => {
  it("are painted by aria-expanded", async () => {
    for (const token of ["as-filters-overflow-trigger", "as-preset-picker-trigger"]) {
      const open = (await parse(token)).filter((u) => u[1] === `.${token}[aria-expanded=true]`);
      expect(open.length, token).toBeGreaterThan(0);
    }
  });
});

describe("dialog tabs", () => {
  /** The declarations of the one rule `token` compiles to under `[state]`. */
  async function stateRule(token: string, state: string) {
    const rules = (await parse(token)).filter((u) => u[1] === `.${token}[${state}]`);
    expect(rules.length, token).toBeGreaterThan(0);
    return Object.assign({}, ...rules.map((u) => parseBody(u[2] || ""))) as Record<string, string>;
  }

  it("the selected tab is painted by aria-selected", async () => {
    const rule = await stateRule("as-config-tab-trigger", "aria-selected=true");
    expect(rule["font-weight"]).toBe("600");
    expect(rule["border-bottom-color"]).toBe("rgb(var(--current-hl))");
  });

  // The panels are `display: flex`, which beats the browser's own rule for `hidden`.
  it("a panel with the hidden attribute is not displayed", async () => {
    for (const token of ["as-config-tab-content", "as-filter-dialog-tab-content"]) {
      expect((await stateRule(token, "hidden")).display, token).toBe("none");
    }
  });
});

describe("as-filters overflow shortcuts", () => {
  // `<AsFilters>` has no wrapper element any more, so there is no bare
  // `as-filters` shortcut to compile — only the `-overflow*` family.
  it("no longer ships a display:contents root shortcut", async () => {
    const uno = await createGenerator(createAsBaseUnoConfig());
    expect(await uno.parseToken("as-filters")).toBeFalsy();
  });

  it("compiles the overflow trigger, badge and panel", async () => {
    const trigger = await parse("as-filters-overflow-trigger");
    // Only the root selector — `btn` also emits descendant rules (the loading
    // overlay) whose declarations would otherwise be merged in.
    const root: Record<string, string> = {};
    for (const util of trigger) {
      if (util[1] === ".as-filters-overflow-trigger") Object.assign(root, parseBody(util[2] || ""));
    }
    // `relative` anchors the count badge; `btn` supplies it and nothing later
    // in the shortcut body may drop it.
    expect(root.position).toBe("relative");
    expect(allDeclarations(await parse("as-filters-overflow-badge")).display).toBe("inline-flex");
    const panel = allDeclarations(await parse("as-filters-overflow"));
    expect(panel["max-height"]).toBe(
      "var(--reka-popper-available-height,var(--radix-popper-available-height))",
    );
    expect(panel["overflow-y"]).toBe("auto");
  });
});

describe("collapsible dirty hook", () => {
  it("paints a left rail on a dirty section without scoping the whole subtree", async () => {
    const utils = await parse("as-collapsible-section");
    const before = utils.filter((u) => (u[1] || "").includes("[data-dirty]"));
    expect(before.length).toBeGreaterThan(0);
    // The rail lives on `::before` — the accent must NOT be declared on the
    // section root, or every descendant label inherits the "modified" look.
    for (const util of before) {
      expect(util[1]).toContain("::before");
    }
    const decls = allDeclarations(before);
    expect(decls.position).toBe("absolute");
    expect(decls.content).toBe('""');
  });

  it("marks the heading itself", async () => {
    const utils = await parse("as-collapsible-title");
    expect(utils.some((u) => (u[1] || "").includes("[data-dirty]"))).toBe(true);
  });
});

describe("as-field-status is visually hidden", () => {
  // It is now an alias for preset-wind3's `sr-only`; these pin the compiled
  // result so a preset swap that stops shipping `sr-only` fails loudly rather
  // than silently un-hiding the node in the footer row.
  it("clips the sr-only status node out of the layout", async () => {
    const decls = allDeclarations(await parse("as-field-status"));
    expect(decls.position).toBe("absolute");
    expect(decls.width).toBe("1px");
    expect(decls.height).toBe("1px");
    expect(decls.overflow).toBe("hidden");
    expect(decls["white-space"]).toBe("nowrap");
    expect(decls.clip).toBe("rect(0,0,0,0)");
  });

  it("resolves to exactly the sr-only body", async () => {
    expect(allDeclarations(await parse("as-field-status"))).toEqual(
      allDeclarations(await parse("sr-only")),
    );
  });
});

describe("as-field-input-row lets a custom control fill the row", () => {
  // The row is a flex ROW: without these a custom control's root shrinks to
  // its content width.
  it("a lone child grows and may shrink below its content width", async () => {
    const lone = (await rules("as-field-input-row")).filter(([sel]) => sel.includes(":only-child"));
    expect(Object.assign({}, ...lone.map(([, d]) => d))).toMatchObject({
      flex: "1 1 0%",
      "min-width": "0",
    });
  });

  // A content-width control (a segmented switch) opts out with a flex utility
  // on its own root, whether that root is a bare input / select / textarea or
  // any lone element. Every fill rule weighs one class (the rest sits inside
  // `:where()`), as a utility does, and utilities are emitted after the
  // shortcuts, so the utility wins without `!`.
  it("a flex utility on the direct child of a field row wins over the row's fill", async () => {
    const fills = (await rules("as-field-input-row")).filter(([, d]) => "flex" in d);
    expect([...new Set(fills.map(([sel]) => sel))].toSorted()).toEqual([
      ".as-field-input-row>:where(*:only-child)",
      ".as-field-input-row>:where(input,select,textarea)",
    ]);
    const uno = await createGenerator(createAsBaseUnoConfig());
    const { css } = await uno.generate(new Set(["as-field-input-row", "flex-none"]), {
      preflights: false,
      safelist: false,
    });
    const utility = css.indexOf(".flex-none{");
    for (const sel of fills.map(([s]) => s)) {
      const fill = css.indexOf(`${sel}{`);
      expect(fill, sel).toBeGreaterThanOrEqual(0);
      expect(utility, sel).toBeGreaterThan(fill);
    }
  });
});

describe("the required marker is drawn, not announced", () => {
  // WHY: the generated ` *` was part of the control's accessible name ("Reason star"),
  // though the control carries `aria-required`. Its alternative text is empty; the plain
  // `content` before it serves a browser without the alternative-text form.
  it.each([
    ["as-default-field", ".as-default-field.required .as-field-label::after{"],
    ["as-consent-array-text", ".as-consent-array-text.required::after{"],
  ])("%s", async (token, selector) => {
    const uno = await createGenerator(createAsBaseUnoConfig());
    const { css } = await uno.generate(token, { preflights: false, safelist: false });
    const rule = css.split("\n").find((line) => line.startsWith(selector));
    expect(rule).toContain('content:" *";content:" *" / "";');
  });
});

/** `[selector, declarations]` for every rule a token produced. */
async function rules(token: string): Promise<[string, Record<string, string>][]> {
  return (await parse(token)).map((u) => [String(u[1] ?? ""), parseBody(u[2] || "")]);
}

describe("disabled-with-reason action chrome (aria-disabled)", () => {
  // A button is dimmed by vunor's `disabled-soft` (its shared disabled
  // definition covers `aria-disabled="true"`), and the c8 hover / press gate
  // skips it — so nothing here pins hover / active by hand. A menu item is
  // dimmed by color, as `opacity` would take the reason in it along.
  // `:is(<list>)` paints the disabled state; `:not(<list>)` gates the washes.
  const WHEN_DISABLED = ":is(:disabled,[disabled],[aria-disabled=true],[data-disabled])";
  const paintOf = async (token: string) =>
    (await rules(token)).filter(([sel]) => sel.endsWith(WHEN_DISABLED));
  for (const prefix of ["as-table-actions", "as-row-actions"]) {
    it(`${prefix}-menu-item dims the text and icon of an aria-disabled item, not its reason`, async () => {
      const item = await rules(`${prefix}-menu-item`);
      const disabled = `.${prefix}-menu-item:is([aria-disabled=true])`;
      const text = item.find(([sel]) => sel.endsWith(disabled));
      expect(text?.[1]).toMatchObject({
        cursor: "not-allowed",
        color: "rgb(var(--current-text) / 0.4)",
      });
      // Twice its class: the highlight paints the text as well, and comes later.
      expect(text?.[0].split(`.${prefix}-menu-item`)).toHaveLength(3);
      // The reason is inside of the item: only the icon may have an `opacity`.
      const dimmed = item.filter(([, decls]) => decls.opacity !== undefined);
      expect(dimmed.map(([sel, decls]) => [sel.split(" ").at(-1), decls.opacity])).toEqual([
        [`.${prefix}-menu-item-icon`, "0.4"],
      ]);
      expect(allDeclarations(await parse(`${prefix}-menu-item-reason`)).color).toBe(
        "rgb(var(--current-text) / 0.65)",
      );
    });

    it(`${prefix}-btn paints the disabled treatment on aria-disabled`, async () => {
      // `as-table-actions-btn` also composes `btn`, whose own disabled paint
      // (opacity 0.8) sits on the same selector list — either way the button
      // is dimmed with a not-allowed cursor.
      const paint = await paintOf(`${prefix}-btn`);
      expect(paint.length).toBeGreaterThan(0);
      for (const [, decls] of paint) {
        expect(decls.cursor).toBe("not-allowed");
        expect(Number(decls.opacity)).toBeLessThan(1);
      }
    });

    it(`${prefix}-btn hover / press wash skips aria-disabled`, async () => {
      const washes = (await rules(`${prefix}-btn`)).filter(
        ([sel]) => sel.includes(":hover") || sel.includes(":active"),
      );
      expect(washes.length).toBeGreaterThan(0);
      for (const [sel] of washes) expect(sel).toContain(`:not(`);
    });

    it(`${prefix}-menu-item-reason wraps under the label`, async () => {
      expect(allDeclarations(await parse(`${prefix}-menu-item-reason`))).toMatchObject({
        display: "block",
        "white-space": "normal",
        "max-width": "20em",
      });
    });

    it(`${prefix}-intent-* never tints a disabled menu item`, async () => {
      const itemRules = (await rules(`${prefix}-intent-negative`)).filter(([sel]) =>
        sel.includes(`${prefix}-menu-item`),
      );
      // hover + highlighted background, hover + highlighted icon — all four
      // compiled, each excluding `[aria-disabled]`.
      expect(itemRules.flatMap(([sel]) => sel.split(",")).length).toBeGreaterThanOrEqual(4);
      for (const [sel] of itemRules) {
        for (const part of sel.split(",")) expect(part).toContain(":not([aria-disabled])");
      }
    });
  }
});

describe("touch-safe hover", () => {
  // On a touch screen a tap leaves the element in `:hover`; an ungated hover
  // paint sticks to whatever was tapped last. vunor's `whenHover` /
  // `whenHoverIdle` / `whenCanHover` keys gate it on `@media (hover: hover)`.
  // Compiles every shortcut: on a busy machine that takes longer than the usual limit.
  it("every :hover rule of every shortcut sits in @media (hover: hover)", async () => {
    const uno = await createGenerator(createAsBaseUnoConfig());
    const ungated: string[] = [];
    for (const name of Object.keys(allShortcuts)) {
      for (const util of (await uno.parseToken(name)) ?? []) {
        const [, selector, , parent] = util;
        if (
          String(selector ?? "").includes(":hover") &&
          !String(parent ?? "").includes("hover:hover")
        )
          ungated.push(`${name}: ${selector}`);
      }
    }
    expect(ungated).toEqual([]);
  }, 30_000);

  // The gated block is emitted after the plain state rules, so a hovered
  // selected row restates its tint after the row hover; otherwise the hover
  // wash would replace the selection tint on a mouse.
  it("a hovered selected row keeps its tint", async () => {
    const uno = await createGenerator(createAsBaseUnoConfig());
    const { css } = await uno.generate("as-table", { preflights: false, safelist: false });
    const gated = css.slice(css.indexOf("@media(hover:hover)"));
    const hover = gated.indexOf(".as-table tbody tr:hover{");
    expect(hover).toBeGreaterThan(0);
    for (const state of ["[data-state=checked]", "[aria-selected=true]"]) {
      expect(gated.indexOf(`.as-table tbody tr:hover:where(${state})`), state).toBeGreaterThan(
        hover,
      );
    }
  });

  // The label is underlined on hover, the kbd hint next to it is not.
  it("the filter dropdown footer underlines a hovered button's label, not its kbd hint", async () => {
    const hover = (await rules("as-filter-field-dropdown-footer")).filter(([sel]) =>
      sel.includes(":hover"),
    );
    expect(hover.map(([sel]) => sel)).toEqual([
      ".as-filter-field-dropdown-footer button:hover :not(.as-kbd)",
    ]);
    expect(hover[0][1]["text-decoration-line"]).toBe("underline");
  });

  it("the column resize handle's hover stands aside while it is pressed", async () => {
    const hover = (await rules("as-th-resize-handle")).filter(([sel]) => sel.includes(":hover"));
    expect(hover.length).toBeGreaterThan(0);
    for (const [sel] of hover) expect(sel).toContain(":not(:active)");
  });
});

/** Declarations of the rules a token produced for exactly `selector`. */
async function declsAt(token: string, selector: string): Promise<Record<string, string>> {
  const at = (await rules(token)).filter(([sel]) => sel === selector);
  return Object.assign({}, ...at.map(([, d]) => d));
}

it("the cell of a row that cannot be selected shows the reason while its checkbox has the focus", async () => {
  const focused = ".as-td-select:is([data-reason]):has(.as-table-checkbox:focus)";
  expect(await declsAt("as-td-select", `${focused}::after`)).toMatchObject({
    content: "attr(data-reason)",
    position: "absolute",
  });
  expect((await declsAt("as-td-select", focused)).overflow).toBe("visible !important");
});

describe("tap targets follow the fingertip steps", () => {
  // Fine-pointer sizes equal today's; vunor 0.5.0 reads the xs / s / m steps
  // from `--v-fingertip-*`, so one coarse-pointer rule raises all of them.
  // XS is whatever the xs step compiles to under this preset (the size itself
  // with vunor 0.4.x, `var(--v-fingertip-xs)` from 0.5.0), so each case checks
  // that a rule uses the step, not how vunor writes it.
  let XS: string;
  beforeAll(async () => {
    XS = allDeclarations(await parse("h-fingertip-xs")).height;
    expect([defaultAsVunorOptions.fingertip.xs, "var(--v-fingertip-xs)"]).toContain(XS);
  });

  it("a small control keeps its size and gets a centred ::after hit area", async () => {
    for (const [token, position] of [
      ["as-table-checkbox", "relative"],
      ["as-th-btn", "relative"],
      ["as-ref-clear", "absolute"],
      ["as-field-remove-btn", "relative"],
    ]) {
      expect((await declsAt(token, `.${token}`)).position, token).toBe(position);
      expect(await declsAt(token, `.${token}::after`), token).toMatchObject({
        content: '""',
        position: "absolute",
        left: "50%",
        top: "50%",
        width: XS,
        height: XS,
        "min-width": "100%",
        "min-height": "100%",
      });
    }
  });

  it("table rows are at least the xs step tall, so a hit area is not clipped", async () => {
    expect((await declsAt("as-table", ".as-table tr:not([aria-hidden=true])")).height).toBe(XS);
    // The virtualizer's `aria-hidden` spacer rows keep their exact height.
    expect((await declsAt("as-table", ".as-table tr")).height).toBeUndefined();
  });

  it("menu and list items, tabs and text buttons have an xs floor", async () => {
    for (const token of [
      "as-column-menu-item",
      "as-row-actions-menu-item",
      "as-table-actions-menu-item",
      "as-preset-picker-item",
      "as-preset-picker-action",
      "as-dropdown-item",
      "as-ref-item",
      "as-multi-select-item",
      "as-config-tab-trigger",
      "as-filter-add-condition",
      "as-filter-shortcut-btn",
    ]) {
      expect((await declsAt(token, `.${token}`))["min-height"], token).toBe(XS);
    }
    const footer = ".as-filter-field-dropdown-footer button";
    expect((await declsAt("as-filter-field-dropdown-footer", footer))["min-height"]).toBe(XS);
  });

  it("header-row controls and multi-select chips are the xs step tall", async () => {
    for (const token of [
      "as-optional-clear",
      "as-variant-trigger",
      "as-dropdown-trigger",
      "as-multi-select-chip",
    ]) {
      expect((await declsAt(token, `.${token}`)).height, token).toBe(XS);
    }
  });

  // Grown to the step, the × made its label row as tall as an input on a touch
  // screen: labels of a grid row no longer lined up. It keeps the step's
  // default size on every pointer, and its hit area (above) takes the taps.
  it("the remove / unset × keeps its size; the input row stacks above its hit area", async () => {
    const remove = await declsAt("as-field-remove-btn", ".as-field-remove-btn");
    expect([remove.width, remove.height]).toEqual(["1.5em", "1.5em"]);
    expect((await declsAt("as-field-input-row", ".as-field-input-row")).position).toBe("relative");
  });

  // WHY: centred, the area reached the field above and the field's next row —
  // the input under a label row, the footer's action link under a checkbox row
  // (see `as-field-remove-btn`). The parent-keyed variant must compile —
  // UnoCSS drops a variant it cannot parse without a word.
  it("in a field's top row the ×'s hit area rises at most 1em and ends 0.5em under it", async () => {
    const topRow = await declsAt(
      "as-field-remove-btn",
      ":is(.as-field-header-actions,.as-checkbox-row)>.as-field-remove-btn::after",
    );
    expect(topRow.top).toBe("max(-1em,min(0px,(100% - var(--v-fingertip-xs)) / 2))");
    expect(topRow["--un-translate-y"]).toBe("0");
    expect(topRow["max-height"]).toBe("calc(100% + 1.5em)");
  });

  // Shorter than the xs step on a fine pointer, and a hit area would reach a
  // neighbour: these grow on a coarse pointer only.
  it("a coarse pointer grows the controls that are shorter than the xs step", async () => {
    for (const [token, decls] of [
      ["as-decimal-decimal", { "min-width": XS }],
      ["as-field-action-link", { "min-height": XS }],
      ["as-filter-dialog-clear-all", { "min-height": XS }],
      ["as-multi-select-chip-remove", { width: XS, height: XS }],
      ["as-multi-select-clear", { width: XS, height: XS }],
    ] as const) {
      const utils = await parse(token);
      const coarse = utils.filter((u) => String(u[3] ?? "").includes("pointer:coarse"));
      expect(allDeclarations(coarse), token).toMatchObject(decls);
      const plain = allDeclarations(utils.filter((u) => !u[3] && u[1] === `.${token}`));
      for (const prop of Object.keys(decls)) expect(plain[prop], `${token} ${prop}`).not.toBe(XS);
    }
  });

  it("the picker button stacks above the reference ×'s hit area", async () => {
    expect((await declsAt("as-ref-picker-browse", ".as-ref-picker-browse")).position).toBe(
      "relative",
    );
  });

  it("a reference input's text stops short of its × while the × shows", async () => {
    const at = ".as-ref-anchor:has(>.as-ref-clear)>input";
    expect((await declsAt("as-ref-anchor", at))["padding-right"]).toBe(`${XS} !important`);
  });

  // UnoCSS drops what it cannot parse without a word.
  it("a number input has no room for the browser's arrows behind its number", async () => {
    const at = ".as-default-field input[type=number]";
    expect(await declsAt("as-default-field", at)).toMatchObject({
      "text-align": "right",
      appearance: "textfield",
    });
    const arrows = await declsAt("as-default-field", `${at}::-webkit-inner-spin-button`);
    expect(arrows).toMatchObject({ appearance: "none", margin: "0" });
  });

  it("the filter dialog is as high as its content, and of a fixed height with a list in it", async () => {
    const content = allDeclarations(await parse("as-filter-dialog-content"));
    const list = "clamp(min(38em,90vh),70vh,46em)";
    expect(content).toMatchObject({
      height: "var(--as-dialog-height,auto)",
      "max-height": list,
      top: `calc(50vh - ${list} / 2)`,
    });
    expect(allDeclarations(await parse("as-filter-dialog-has-value-help"))).toMatchObject({
      "--as-dialog-height": list,
    });
  });

  it("the settings dialog's tab list scrolls sideways instead of clipping a tab", async () => {
    expect(allDeclarations(await parse("as-config-tabs-list"))["overflow-x"]).toBe("auto");
  });
});

const iconsPresetName = (presets: ReturnType<typeof asPresetVunor>) =>
  presets.filter((p) => /icons/i.test(p.name ?? ""));

describe("asPresetVunor({ icons })", () => {
  it("registers the baked icons preset by default", () => {
    expect(iconsPresetName(asPresetVunor())).toHaveLength(1);
  });

  it("skips the baked icons preset when icons: false, keeping everything else", () => {
    const off = asPresetVunor({ icons: false });
    expect(iconsPresetName(off)).toHaveLength(0);
    // Same preset list otherwise — only the icons entry is gone.
    expect(off).toHaveLength(asPresetVunor().length - 1);
    expect(off.some((p) => p.name === "atscript-ui-extractors")).toBe(true);
    expect(off.some((p) => p.name === "atscript-ui-form-grid")).toBe(true);
  });

  it("still compiles shortcuts with icons off", async () => {
    const uno = await createGenerator({
      ...createAsBaseUnoConfig(),
      presets: asPresetVunor({ icons: false }),
    });
    expect(await uno.parseToken("as-table-actions-more")).toBeTruthy();
  });
});

it("a touch on the handle that resizes a column does not scroll the table", async () => {
  const decls = allDeclarations(await parse("as-th-resize-handle"));
  expect(decls["touch-action"]).toBe("none");
});

it("the grip of a list in the settings: the finger drags by it alone, and hits it", async () => {
  const utils = await parse("as-orderable-list-grip");
  const at = (coarse: boolean) =>
    allDeclarations(utils.filter((u) => String(u[3] ?? "").includes("pointer:coarse") === coarse));
  expect(at(false)).toMatchObject({
    "touch-action": "none",
    "user-select": "none",
    width: "0.8em",
  });
  expect(at(true)).toMatchObject({
    width: "var(--v-fingertip-s)",
    height: "var(--v-fingertip-s)",
  });
  expect(allDeclarations(await parse("as-orderable-list-item"))["touch-action"]).toBeUndefined();
});

it("without hover a row of the settings shows its buttons, but for the first and the last", async () => {
  const utils = await parse("as-orderable-list-item-actions");
  const coarse = utils.filter((u) => String(u[3] ?? "").includes("pointer:coarse"));
  expect(allDeclarations(coarse)).toMatchObject({ opacity: "1", "pointer-events": "auto" });
  const hidden = coarse.filter((u) => u[1]?.includes(":is(:first-child,:last-child)"));
  expect(allDeclarations(hidden).display).toBe("none");
});

describe("forced colors (high contrast themes)", () => {
  it("an icon, which is a background, keeps the color of the text", async () => {
    const decls = allDeclarations(await parse("i-as-close"));
    expect(decls["forced-color-adjust"]).toBe("preserve-parent-color");
  });

  // `outline-none` is a transparent line, which these themes always show.
  it("a menu item has an outline only when it is highlighted", async () => {
    const [base] = await parse("as-column-menu-item");
    expect(parseBody(base[2] || "").outline).toBe("2px none");
  });
});

it("a card has its frame, its room and its layer only without `as-no-card` on it or around it", async () => {
  const utils = await parse("as-card");
  expect(utils.length).toBeGreaterThan(0);
  for (const [, selector] of utils) {
    expect(selector).toContain(":where(:not(.as-no-card,.as-no-card *))");
  }
  expect(allDeclarations(utils)).toMatchObject({ "border-width": "1px", padding: "1em" });
  const uno = await createGenerator(createAsBaseUnoConfig());
  expect(await uno.parseToken("as-no-card")).toBeFalsy();
});
