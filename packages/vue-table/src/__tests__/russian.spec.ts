import { mount } from "@vue/test-utils";
import { afterEach, expect, it } from "vitest";
import { defineComponent, h } from "vue";
import { provideAsLocale } from "@atscript/vue-form";
import { RUSSIAN_ROWS, russian } from "../../../ui-core/src/__tests__/russian";
import AsExportButton from "../components/as-export-button.vue";
import AsTableRoot from "../components/as-table-root.vue";
import { cleanUp, openSalesClient, settle } from "./totals-helpers";

afterEach(cleanUp);

it.each(RUSSIAN_ROWS)("the word for %i rows is that of the app's language", async (count, text) => {
  const { client, pages } = await openSalesClient();
  const read = pages.getMockImplementation()!;
  pages.mockImplementation(async (...query) => ({ ...(await read(...query)), count }));
  const App = defineComponent({
    setup() {
      provideAsLocale(() => "ru", russian);
      return () =>
        h(AsTableRoot as never, { url: "/sales", clientFactory: () => client }, () => [
          h(AsExportButton, { format: "xlsx" }),
        ]);
    },
  });
  const page = mount(App, { attachTo: document.body });
  await settle();
  await page.get(".as-export-button-btn").trigger("click");
  await settle();
  expect(document.querySelector("[role=dialog]")!.textContent).toContain(text);
  page.unmount();
});
