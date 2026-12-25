import { expect, it } from "vitest";
import { NullableTypesForm } from "./fixtures/nullable-types.as";
import { renderForm } from "./form-helpers";
import { control, type } from "./helpers";

// WHY: the inputs got the type `union`: a declared textarea was one line, a password could be read.
it("a nullable text or number renders as the declared input", async () => {
  const { container, data } = await renderForm(NullableTypesForm);
  expect(control(container, "About").tagName).toBe("TEXTAREA");
  expect(control(container, "Pin").type).toBe("password");
  expect(control(container, "Stars").type).toBe("number");
  await type(control(container, "About"), "a\nb");
  expect(data.about).toBe("a\nb");
  await type(control(container, "About"), "");
  expect(data.about).toBeNull();
});
