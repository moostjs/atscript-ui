import { expect, it } from "vitest";
import { NullableTypesForm } from "./fixtures/nullable-types.as";
import { fieldOf, mountForm } from "./helpers";

// WHY: the inputs got the type `union`: a declared textarea was one line, a password could be read.
it("a nullable text or number renders as the declared input", async () => {
  const { wrapper, formData } = mountForm(NullableTypesForm);
  const control = (label: string) => fieldOf(wrapper, label).find("input, textarea");
  expect(control("About").element.tagName).toBe("TEXTAREA");
  expect(control("Pin").attributes("type")).toBe("password");
  expect(control("Stars").attributes("type")).toBe("number");
  await control("About").setValue("a\nb");
  expect(formData.value.about).toBe("a\nb");
  await control("About").setValue("");
  expect(formData.value.about).toBeNull();
});
