// The errors of hidden fields show in the form's banner (since 0.1.211): the form's validator
// judges a hidden field as the server does, so its errors are kept, listed with its label.
import { mount, type VueWrapper } from "@vue/test-utils";
import { createFormDef } from "@atscript/ui";
import { installDynamicResolver } from "@atscript/ui-fns";
import { beforeAll, describe, expect, it } from "vitest";
import { defineComponent, h, nextTick, reactive } from "vue";
import AsForm from "../components/as-form.vue";
import type { AsFormExposed } from "../components/types";
import { createDefaultTypes } from "../composables/create-default-types";
import type { TAsHiddenError } from "@atscript/ui-core/form";
import { useAsForm } from "../composables/use-as-form";
import { fieldOf, mountForm } from "./helpers";
import { HiddenErrorsForm } from "./fixtures/hidden-errors.as";

beforeAll(() => {
  installDynamicResolver();
});

const filled = () => ({ name: "Ann", tenant: "", showCode: false, code: "", box: { city: "" } });
const submitOf = (wrapper: VueWrapper) => (wrapper.vm as unknown as AsFormExposed).submit();
const bannerLines = (wrapper: VueWrapper) =>
  wrapper.findAll(".as-form-error-list li").map((li) => li.text());
const ALL = ["Tenant: Tenant is missing", "Code: Code is missing", "City: City is missing"];

describe("the errors of hidden fields (since 0.1.211)", () => {
  // WHY: a hidden required field left empty refused the submit with an error nobody could see.
  it("a submit refused by hidden fields alone lists their errors in the banner, each with its field's label", async () => {
    const { wrapper } = mountForm(HiddenErrorsForm, { initialValue: filled() });
    expect(submitOf(wrapper)).toMatchObject({ ok: false });
    await nextTick();
    expect(wrapper.find(".as-form-error").attributes("role")).toBe("alert");
    expect(bannerLines(wrapper)).toEqual(ALL);
  });

  // WHY: the list follows the banner and the fields' own verdicts — a hidden field's rule did not
  // run live, so a value made invalid again while it was hidden went unreported until a submit.
  it("dismissed until the next submit; a field shown takes its error back; a hidden one is judged live; reset clears", async () => {
    const { wrapper, formData } = mountForm(HiddenErrorsForm, { initialValue: filled() });
    submitOf(wrapper);
    await nextTick();
    await wrapper.find(".as-form-error-dismiss").trigger("click");
    expect(wrapper.find(".as-form-error").exists()).toBe(false);
    submitOf(wrapper);
    await nextTick();
    expect(bannerLines(wrapper)).toEqual(ALL);

    formData.value.showCode = true;
    await nextTick();
    expect(bannerLines(wrapper)).toEqual([ALL[0], ALL[2]]);
    expect(fieldOf(wrapper, "Code").find(".as-error-slot").text()).toBe("Code is missing");

    formData.value.tenant = "acme";
    await nextTick();
    expect(bannerLines(wrapper)).toEqual([ALL[2]]);
    formData.value.tenant = "";
    await nextTick();
    expect(bannerLines(wrapper)).toEqual([ALL[0], ALL[2]]);

    await (wrapper.vm as unknown as AsFormExposed).reset();
    await nextTick();
    expect(wrapper.find(".as-form-error").exists()).toBe(false);
  });

  // WHY: a server error at a hidden field — or below one, where no field is — showed nowhere.
  it("a server error at a hidden field or below one is listed too; one at a shown field is not", async () => {
    const errors = { tenant: "Taken", "box.zip": "Unknown zip", name: "Too short" };
    const { wrapper } = mountForm(HiddenErrorsForm, { initialValue: filled(), errors });
    await nextTick();
    expect(bannerLines(wrapper)).toEqual(["Tenant: Taken", "Box: Unknown zip"]);
    expect(fieldOf(wrapper, "Name").find(".as-error-slot").text()).toBe("Too short");
  });

  // WHY: a banner of your own reads the list where it reads `formError` — in a form root of your
  // own (`useAsForm`, here rendering no field at all) and in the `form.error` slot.
  it("a banner of your own reads `hiddenErrors` from useAsForm and from the form.error slot", async () => {
    const def = createFormDef(HiddenErrorsForm);
    const line = (e: TAsHiddenError) => h("p", `${e.path} ${e.label}: ${e.message}`);
    const formData = reactive({ value: filled() });
    const Root = defineComponent({
      setup() {
        const form = useAsForm({ def: () => def, formData: () => formData });
        return () =>
          h("form", [
            h("button", { type: "button", onClick: () => form.onSubmit() }),
            ...form.hiddenErrors.value.map(line),
          ]);
      },
    });
    const root = mount(Root);
    await root.find("button").trigger("click");
    const expected = [
      "tenant Tenant: Tenant is missing",
      "code Code: Code is missing",
      "box.city City: City is missing",
    ];
    expect(root.findAll("p").map((p) => p.text())).toEqual(expected);

    const form = mount(AsForm as any, {
      props: { def, formData: reactive({ value: filled() }), types: createDefaultTypes() },
      slots: {
        "form.error": (props: { hiddenErrors: TAsHiddenError[] }) =>
          h("div", { class: "mine" }, props.hiddenErrors.map(line)),
      },
    });
    submitOf(form);
    await nextTick();
    expect(form.findAll(".mine p").map((p) => p.text())).toEqual(expected);
  });
});
