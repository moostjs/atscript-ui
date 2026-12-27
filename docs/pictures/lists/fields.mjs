import { css, form } from "./helpers.mjs";

export const fields = {
  "fields-single": { page: "fields-single", crop: form },
  "fields-several": {
    page: "fields-several",
    before: async (tab) => {
      for (const name of ["Address", "Payment"])
        await css(".as-collapsible-header")(tab).filter({ hasText: name }).click();
    },
    crop: form,
  },
};
