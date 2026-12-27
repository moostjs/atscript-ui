import { button, form, input, main, words } from "./helpers.mjs";

const address = { street: "Elm Row 12", city: "Hamburg", zip: "20095" };
const thanks = {
  finished: true,
  message: { level: "success", text: "Thank you! Your order has the number 1133." },
};
const redirect = (target) => ({ type: "redirect", target });

export const workflows = {
  "workflow-steps": {
    page: "form",
    columns: 3,
    steps: [
      { props: { type: "shop/checkout#AddressForm", submit: true, values: address }, crop: form },
      {
        props: { type: "shop/checkout#PaymentForm", submit: true, values: { pay: "invoice" } },
        crop: form,
      },
      { page: "workflow-end", props: { answer: thanks }, crop: main },
    ],
  },
  "workflow-first": {
    page: "form",
    columns: 2,
    steps: [
      {
        props: {
          type: "workflows/hello-world#AddressForm",
          submit: true,
          values: { street: "1 Main St", city: "Berlin", zip: "1011" },
        },
        before: (tab) => button("Order")(tab).click(),
        crop: form,
      },
      {
        page: "workflow-end",
        props: {
          answer: {
            finished: true,
            message: { level: "success", text: "Thank you! It is on its way to Berlin." },
          },
        },
        crop: main,
      },
    ],
  },
  "workflow-errors": {
    page: "form",
    props: {
      type: "workflows/actions#AddressForm",
      submit: true,
      width: 420,
      values: { street: "Elm Row 12", zip: "20095" },
      errors: { zip: "We do not deliver there yet", __form: "Please choose another address" },
    },
    crop: form,
    marks: [
      { at: words("We do not deliver there yet"), text: true, from: "left" },
      { at: words("Please choose another address"), text: true, from: "left" },
      { at: input("Street"), from: "right" },
    ],
  },
  "workflow-actions": {
    page: "form",
    props: {
      type: "shop/checkout#ActionsForm",
      submit: true,
      width: 420,
      values: { street: "Elm Row 12" },
    },
    crop: form,
    marks: [
      { at: button("I do not know my zip code"), from: "right" },
      { at: button("Save for later"), from: "left" },
      { at: button("Continue"), from: "right" },
    ],
  },
  "workflow-ends": {
    page: "workflow-end",
    columns: 2,
    steps: [
      {
        props: {
          answer: {
            ...thanks,
            next: {
              trigger: "manual",
              primary: { label: "Show the order", action: redirect("/orders/1133") },
              options: [{ label: "Back to the shop", action: redirect("/") }],
            },
          },
        },
        crop: main,
      },
      {
        props: {
          answer: {
            finished: true,
            message: { level: "success", text: "Thank you!" },
            next: {
              trigger: "auto",
              timeoutMs: 4000,
              action: redirect("/orders/1133"),
              skipButton: { label: "Go now" },
            },
          },
        },
        crop: main,
      },
    ],
  },
};
