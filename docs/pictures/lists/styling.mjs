import { button, css, dialog, first, form, main, words } from "./helpers.mjs";

const order = { type: "shop/forms#Named", submit: true };

export const styling = {
  "style-names": {
    page: "form",
    props: { ...order, width: 460, open: true, errors: { contact: "We need a name" } },
    crop: form,
    marks: [
      { at: css(".as-form-title"), text: true, from: "left" },
      { at: first(".as-field-label"), text: true, from: "left" },
      { at: words("The day it leaves the house"), text: true, from: "right", distance: 20 },
      { at: first(".as-collapsible-title"), text: true, from: "left" },
      { at: words("We need a name"), text: true, from: "left" },
    ],
  },
  "style-changed": {
    page: "form",
    columns: 2,
    steps: [
      {
        props: {
          type: "forms/index#Order",
          submit: true,
          values: { due: "2026-08-28", total: "1249.50" },
        },
        crop: form,
      },
      {
        props: {
          type: "forms/index#Order",
          submit: true,
          look: "shop-restyled",
          values: { due: "2026-08-28", total: "1249.50" },
        },
        crop: form,
      },
    ],
  },
  "style-touch": {
    page: "form",
    columns: 2,
    steps: [
      {
        props: {
          type: "forms/index#Order",
          submit: true,
          values: { due: "2026-08-28", total: "1249.50" },
        },
        crop: form,
      },
      {
        props: {
          type: "forms/index#Order",
          submit: true,
          look: "shop-touch",
          values: { due: "2026-08-28", total: "1249.50" },
        },
        crop: form,
      },
    ],
  },
  "style-colors": {
    page: "orders",
    props: { url: "/api/guide/orders", fields: [], filters: {}, tools: "none", actions: true },
    height: 620,
    before: async (tab) => {
      await tab.locator("tbody tr").first().locator("button").last().click();
      await button("Postpone")(dialog(tab)).click();
    },
    crop: dialog,
    dialog: true,
    marks: [
      { at: words("Postpone the order"), text: true, from: "left" },
      { at: words("When is it due?"), text: true, from: "left" },
      { at: (tab) => dialog(tab).locator("select"), from: "left" },
      { at: button("Postpone"), from: "bottom" },
    ],
    phone: { height: 440 },
  },
  "style-parts": {
    page: "parts",
    crop: main,
    marks: [
      { at: css(".as-page-header"), from: "left" },
      { at: first(".as-status-badge"), from: "left" },
      { at: css(".as-segment"), from: "left" },
      { at: css(".as-card"), from: "left" },
      { at: css(".as-fpill"), from: "left" },
    ],
  },
};
