import { createDefaultTypes } from "@atscript/vue-form";
import { installDynamicResolver } from "@atscript/ui-fns";
import { flushPromises, mount } from "@vue/test-utils";
import { afterEach, expect, it, vi } from "vitest";
import AsWfForm from "../components/as-wf-form.vue";
import { QuoteForm } from "./fixtures/quote-form.as";
import { mockFetch, mockInputRequired } from "./helpers";

installDynamicResolver();
afterEach(() => vi.unstubAllGlobals());

// WHY: the answer brought the new total and the error about it, and the total hid the error.
it("an error at a computed field stays when the same answer changes its value, until the next answer", async () => {
  const errors = { total: "Above your limit", quantity: "Too many" };
  mockFetch([
    mockInputRequired(QuoteForm, { context: { total: "10 EUR" } }),
    mockInputRequired(QuoteForm, { context: { total: "90 EUR" }, errors }),
    mockInputRequired(QuoteForm, { context: { total: "20 EUR" } }),
  ]);
  const wrapper = mount(AsWfForm as any, {
    props: { path: "/wf", name: "quote", types: createDefaultTypes() },
  });
  await flushPromises();
  const alerts = () => wrapper.findAll("[role=alert]").map((el) => el.text());
  const submit = async () => {
    await wrapper.find("form").trigger("submit");
    await flushPromises();
  };
  const input = (name: string) => wrapper.find<HTMLInputElement>(`input[name="${name}"]`);
  await input("quantity").setValue("9");
  await submit();
  expect(input("total").element.value).toBe("90 EUR");
  expect(alerts()).toEqual([errors.quantity, errors.total]);
  await input("quantity").setValue("2");
  expect(alerts()).toEqual([errors.total]);
  await submit();
  expect(input("total").element.value).toBe("20 EUR");
  expect(alerts()).toEqual([]);
});
