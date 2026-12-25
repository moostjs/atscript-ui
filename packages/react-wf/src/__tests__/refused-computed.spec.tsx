import { StrictMode } from "react";
import { createDefaultTypes } from "@atscript/react-form";
import { installDynamicResolver } from "@atscript/ui-fns";
import { expect, it } from "vitest";
import { AsWfForm } from "../index";
import { QuoteForm } from "./fixtures/quote-form.as";
import { render, server, settle, step, type } from "./helpers";

installDynamicResolver();
const types = createDefaultTypes();

// WHY: the answer brought the new total and the error about it, and the total hid the error.
it("an error at a computed field stays when the same answer changes its value, until the next answer", async () => {
  const errors = { total: "Above your limit", quantity: "Too many" };
  const { fetch } = server(
    step(QuoteForm, { context: { total: "10 EUR" } }),
    step(QuoteForm, { context: { total: "90 EUR" }, errors }),
    step(QuoteForm, { context: { total: "20 EUR" } }),
  );
  const { container } = await render(
    <StrictMode>
      <AsWfForm path="/wf" name="quote" types={types} fetch={fetch} />
    </StrictMode>,
  );
  await settle();
  const alerts = () =>
    [...container.querySelectorAll("[role=alert]")].map((el) => el.textContent!.trim());
  const input = (name: string) =>
    container.querySelector<HTMLInputElement>(`input[name="${name}"]`)!;
  const submit = async () => {
    container.querySelector("form")!.requestSubmit();
    await settle();
  };
  await type(input("quantity"), "9");
  await submit();
  expect(input("total").value).toBe("90 EUR");
  expect(alerts()).toEqual([errors.quantity, errors.total]);
  await type(input("quantity"), "2");
  expect(alerts()).toEqual([errors.total]);
  await submit();
  expect(input("total").value).toBe("20 EUR");
  expect(alerts()).toEqual([]);
});
