import { expect, it } from "vitest";
import type { AsFormExposed } from "../components/types";
import { RequiredForm } from "./fixtures/form-features.as";
import { mountForm } from "./helpers";

// WHY: only the form's own button was disabled. One outside the form, the Enter of an input next to
// it (`form="…"`) and `submit()` sent the same record again while the first save ran.
it("a loading form submits by nothing: not its event, not `submit()`, not a double click", async () => {
  const { wrapper } = mountForm(RequiredForm, { initialValue: { name: "Bob" } });
  const outside = document.createElement("button");
  outside.type = "submit";
  document.body.append(wrapper.element, outside);
  wrapper.element.id = "order";
  outside.setAttribute("form", "order");
  try {
    outside.click();
    expect(wrapper.emitted("submit")).toHaveLength(1);
    await wrapper.setProps({ loading: true });
    outside.click();
    (wrapper.element as HTMLFormElement).requestSubmit();
    expect((wrapper.vm as unknown as AsFormExposed).submit()).toEqual({ ok: false, errors: [] });
    expect(wrapper.emitted("submit")).toHaveLength(1);
    expect(wrapper.emitted("error")).toBeUndefined();
  } finally {
    wrapper.element.remove();
    outside.remove();
  }
});
