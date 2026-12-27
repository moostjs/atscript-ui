import { css, form } from "./helpers.mjs";

export const fields = {
  "fields-single": {
    page: "form",
    props: {
      type: "shop/field-types#SingleValues",
      values: {
        contact: "Mila Verhoeven",
        parcels: 3,
        total: "1249.50",
        status: "open",
        due: "2026-08-28",
        pickUp: Date.UTC(2026, 7, 27, 9, 30),
        customerId: 101,
        giftWrap: true,
      },
    },
    crop: form,
  },
  "fields-several": {
    page: "form",
    props: {
      type: "shop/field-types#SeveralValues",
      values: {
        shipping: ["road", "rail"],
        copyTo: ["office@example.com"],
        address: { street: "Elm Row 12", city: "Hamburg" },
        payment: { kind: "invoice", vat: "DE123456789" },
        parcel: [30, 20, 10],
      },
    },
    before: async (tab) => {
      for (const name of ["Address", "Payment"])
        await css(".as-collapsible-header")(tab).filter({ hasText: name }).click();
    },
    crop: form,
  },
};
