import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vite-plus/test";
import DemoGrowingTextarea from "../components/custom/DemoGrowingTextarea.vue";

describe("DemoGrowingTextarea", () => {
  it("points the textarea's aria-describedby at the field's ariaDescribedBy", () => {
    const wrapper = mount(DemoGrowingTextarea, {
      props: {
        onBlur: () => {},
        model: { value: "Hello" },
        type: "bio",
        path: "bio",
        displayText: () => "Hello",
        inputId: "bio-input",
        errorId: "bio-err",
        descId: "bio-desc",
        error: "Too short",
        ariaDescribedBy: "bio-err",
      },
    });
    const textarea = wrapper.find("textarea");
    expect(textarea.attributes("id")).toBe("bio-input");
    expect(textarea.attributes("aria-describedby")).toBe("bio-err");
  });
});
