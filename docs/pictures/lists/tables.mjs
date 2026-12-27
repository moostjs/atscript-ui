import { button, css, dialog, first } from "./helpers.mjs";

const label = (name) => (tab) =>
  tab.locator(".as-export-dialog-label").getByText(name, { exact: true });

export const tables = {
  "export-dialog": {
    page: "orders",
    height: 720,
    before: (tab) => button("Export")(tab).click(),
    crop: dialog,
    dialog: true,
    marks: [
      { at: css(".as-export-dialog-count"), from: "left" },
      { at: label("File"), from: "left" },
      { at: label("Names"), from: "left" },
      { at: label("Columns"), from: "left" },
      { at: first(".as-export-dialog-file"), from: "left", shift: 40 },
    ],
    phone: { height: 700 },
  },
};
