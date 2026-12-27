import {
  button,
  css,
  dialog,
  first,
  form,
  input,
  main,
  section,
  several,
  words,
} from "./helpers.mjs";

const popup = css("[data-reka-popper-content-wrapper]");
const save = (tab) => tab.getByRole("button", { name: /^(Save|Submit)$/ }).click();
const customer = (tab) => tab.getByLabel("Customer", { exact: true });

const address = {
  type: "forms/grid-layout#Address",
  values: {
    street: "Elm Row",
    houseNumber: "12",
    zip: "20095",
    city: "Hamburg",
    country: "Germany",
  },
};

export const forms = {
  "forms-errors": {
    page: "form",
    props: {
      type: "shop/forms#Refused",
      open: false,
      submit: true,
      width: 540,
      values: { email: "mila@example.com", shipTo: { street: "Elm Rwo 12", city: "Hamburg" } },
      errors: {
        email: "This email is taken",
        "shipTo.street": "We cannot find this street",
        greeting: "Write a greeting",
        __form: "The order was not saved",
      },
    },
    crop: form,
    marks: [
      { at: words("This email is taken"), text: true, from: "left" },
      { at: words("We cannot find this street"), text: true, from: "left" },
      { at: css(".as-form-error"), from: "left" },
    ],
  },
  "forms-choices": {
    page: "form",
    props: {
      type: "shop/forms#Choices",
      width: 540,
      values: { shipping: "road", tags: ["fragile", "gift"], extras: ["express"] },
    },
    before: (tab) => input("Extras")(tab).click(),
    focus: true,
    crop: several(form, popup),
    marks: [
      { at: input("Status"), from: "left" },
      { at: (tab) => tab.getByRole("radiogroup"), from: "left", bracket: true },
      { at: words("Tags"), text: true, from: "left" },
      { at: popup, from: "left" },
    ],
  },
  "forms-languages": {
    page: "form",
    columns: 2,
    steps: ["en-US", "de-DE"].map((language) => ({
      props: {
        type: "forms/locale#Order",
        language,
        values: { total: "1249.50", weight: "2.500", pieces: 3, discount: 5 },
      },
      crop: form,
    })),
  },
  "forms-grid": {
    page: "form",
    steps: [
      { props: { ...address, width: 600 }, crop: form },
      { props: { ...address, width: 300 }, crop: form },
    ],
    phone: {
      steps: [
        { props: { ...address, width: 490, zoom: 0.62 }, crop: form },
        { props: { ...address, width: 300 }, crop: form },
      ],
    },
  },
  "forms-actions": {
    page: "form",
    props: {
      type: "shop/forms#Actions",
      submit: true,
      width: 540,
      values: { product: "Teapot", pieces: 2 },
    },
    crop: form,
    marks: [
      { at: button("Check the voucher"), from: "right" },
      { at: button("Save for later"), from: "left" },
      { at: button("Place the order"), from: "right" },
      { at: words("Need help?"), text: true, from: "left" },
    ],
  },
  "forms-nested": {
    page: "form",
    props: {
      type: "forms/nested-objects#Order",
      width: 540,
      values: {
        due: "2026-08-28",
        shipTo: { street: "Elm Row 12", city: "Hamburg", zip: "20095" },
      },
    },
    before: (tab) => section("Ship to")(tab).click(),
    crop: form,
    marks: [
      { at: (tab) => tab.getByRole("heading", { name: "Ship to" }), text: true, from: "left" },
      { at: button("Add Billing address"), from: "left", arrow: true },
    ],
  },
  "forms-sections": {
    page: "form",
    props: { type: "forms/sections#Order", submit: true },
    columns: 2,
    steps: [
      { before: save, crop: form },
      {
        before: async (tab) => {
          for (const name of ["Ship to", "Contact"]) await section(name)(tab).click();
        },
        crop: form,
      },
    ],
  },
  "forms-arrays": {
    page: "form",
    props: {
      type: "forms/arrays#Order",
      width: 580,
      values: {
        lines: [
          { product: "Teapot", pieces: 2 },
          { product: "Cup", pieces: 6 },
        ],
      },
    },
    crop: form,
    marks: [
      { at: (tab) => tab.getByRole("heading", { name: "Line #1" }), text: true, from: "left" },
      { at: first(".as-field-remove-btn"), from: "left", distance: 16, arrow: true },
      { at: button("Add line"), from: "left", arrow: true },
      { at: button("Add Send a copy to"), from: "left", arrow: true },
    ],
  },
  "forms-unions": {
    page: "form",
    props: { type: "forms/unions#Order", open: true },
    columns: 2,
    steps: [
      {
        before: (tab) => tab.getByRole("button", { name: /Card/ }).click(),
        crop: several(form, css(".as-dropdown-menu")),
      },
      {
        before: async (tab) => {
          await tab.locator(".as-dropdown-menu").getByText("Invoice").click();
          await input("VAT number")(tab).fill("NL123456789");
        },
        crop: form,
      },
    ],
  },
  "forms-optional": {
    page: "form",
    props: { type: "forms/optional-fields#discount" },
    columns: 3,
    steps: [
      { crop: form },
      { before: (tab) => words("Not set")(tab).click(), focus: true, crop: form },
      { before: (tab) => tab.keyboard.type("10"), focus: true, crop: form },
    ],
  },
  "forms-reference": {
    page: "form",
    props: { type: "forms/references#Order", values: { customerId: 101 } },
    columns: 2,
    steps: [
      { crop: form },
      { before: (tab) => customer(tab).click(), focus: true, crop: several(form, popup) },
    ],
  },
  "forms-reference-dialog": {
    page: "form",
    props: { type: "forms/references#Order", dialogs: true, width: 420 },
    dialog: true,
    height: 760,
    steps: [
      {
        before: (tab) => customer(tab).click(),
        focus: true,
        frame: false,
        crop: several(form, popup),
      },
      { before: (tab) => tab.getByText("See all").click(), crop: dialog },
    ],
    phone: { height: 600 },
  },
  "forms-conflict": {
    page: "form",
    props: {
      type: "forms/canonical-example#Order",
      submit: true,
      width: 540,
      notice: "Somebody else has changed this too: note. Save again to replace it.",
      stored: {
        id: 1127,
        due: "2026-08-28",
        status: "open",
        trackingCode: "",
        note: "Call before",
        version: 3,
      },
      values: { note: "Leave it at the gate" },
      fresh: {
        id: 1127,
        due: "2026-08-28",
        status: "shipped",
        trackingCode: "NB-20714",
        note: "Call twice",
        version: 4,
      },
    },
    crop: main,
    marks: [
      { at: css(".shop-notice"), from: "right" },
      { at: several(input("Status"), input("Tracking code")), from: "right", bracket: true },
      { at: input("Note"), from: "right" },
      { at: button("Save"), from: "right" },
    ],
  },
  "forms-changed": {
    page: "form",
    props: {
      type: "shop/forms#Changed",
      open: true,
      width: 580,
      stored: {
        due: "2026-08-28",
        contact: "Mila Verhoeven",
        shipTo: { street: "Elm Row 12", city: "Hamburg" },
        copyTo: [],
      },
      values: {
        due: "2026-08-31",
        shipTo: { street: "Elm Row 21", city: "Hamburg" },
        copyTo: ["office@example.com"],
      },
    },
    crop: form,
    marks: [
      { at: input("Due"), from: "left", away: 10 },
      {
        at: (tab) => tab.getByRole("heading", { name: "Ship to" }),
        text: true,
        from: "left",
        away: 10,
      },
      {
        at: (tab) => tab.getByRole("heading", { name: "Send a copy to" }),
        text: true,
        from: "left",
        away: 10,
      },
    ],
  },
  "forms-places": {
    page: "form",
    props: {
      type: "forms/index#Order",
      width: 580,
      places: ["header", "before", "after", "error", "submit", "footer"],
      values: { due: "2026-08-28", total: "1249.50" },
      errors: { __form: "The order was not saved" },
      submit: true,
    },
    crop: form,
  },
  "forms-section-parts": {
    page: "form",
    props: {
      type: "forms/collapsible-sections#Order",
      values: {
        parcels: [
          { id: "1", code: "NB-20714-DE" },
          { id: "2", code: "NB-20715-DE" },
        ],
      },
    },
    crop: form,
    marks: [
      { at: css(".shop-extra"), from: "top" },
      { at: css(".as-status-badge"), from: "top" },
      { at: button("Print labels"), from: "top" },
      { at: css(".shop-list"), from: "left" },
    ],
  },
  "forms-section-levels": {
    page: "form",
    props: {
      type: "shop/forms#Levels",
      open: true,
      width: 540,
      values: {
        delivery: {
          carrier: "Northbound",
          pickUp: { place: "Gate 4", contact: { name: "Mila Verhoeven" } },
        },
      },
    },
    crop: form,
    marks: [
      { at: (tab) => tab.getByRole("heading", { name: "Delivery" }), text: true, from: "left" },
      { at: (tab) => tab.getByRole("heading", { name: "Pick up" }), text: true, from: "left" },
      { at: (tab) => tab.getByRole("heading", { name: "Contact" }), text: true, from: "left" },
    ],
  },
  "forms-sign-up": {
    page: "form",
    props: {
      type: "forms/aooth-components#SignUp",
      submit: true,
      width: 460,
      values: { password: "teapot-with-cups", consents: ["terms"] },
      context: {
        policies: [
          { rule: "(v) => v.length >= 12", description: "At least 12 characters" },
          { rule: "(v) => /[0-9]/.test(v)", description: "A digit" },
        ],
        consents: [
          {
            id: "terms",
            text: "I accept the [terms](https://shop.example/terms)",
            required: "Please accept the terms",
          },
          { id: "news", text: "Send me offers by email" },
        ],
      },
    },
    crop: form,
    marks: [
      { at: css(".as-password-rules"), from: "left", bracket: true },
      {
        at: several(
          ...["I accept the", "Send me offers"].map(
            (text) => (tab) => tab.getByRole("checkbox", { name: text }),
          ),
        ),
        from: "left",
        bracket: true,
      },
    ],
  },
  "forms-codes": {
    page: "form",
    columns: 2,
    steps: [
      {
        props: {
          type: "forms/aooth-components#Authenticator",
          context: {
            uri: "otpauth://totp/Shop:mila@example.com?secret=JBSWY3DPEHPK3PXP&issuer=Shop",
            recoveryCode: "k7qm-2xvd-9rtf",
          },
        },
        crop: form,
      },
      {
        props: {
          type: "forms/aooth-components#RecoveryCodes",
          submit: true,
          context: {
            codes: ["k7qm-2xvd", "9rtf-ph3c", "w4nz-8jbe", "m2sg-6yka", "t5ud-3fqx", "c8hr-7vlw"],
          },
        },
        crop: form,
      },
    ],
  },
};
