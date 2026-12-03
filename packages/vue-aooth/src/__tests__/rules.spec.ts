import { defineAnnotatedType, type TAtscriptAnnotatedType } from "@atscript/typescript/utils";
import { createFormData, createFormDef } from "@atscript/ui";
import { AsForm, createDefaultTypes, useAsField } from "@atscript/vue-form";
import { mount } from "@vue/test-utils";
import { describe, expect, it, vi } from "vitest";
import { defineComponent, h, markRaw, nextTick, reactive, type PropType } from "vue";
import { consentRule, evaluatePasswordPolicies } from "../rules";

const policies = [
  { rule: "(p) => p.length >= 8", description: "At least 8 characters" },
  { rule: "(p) => /[0-9]/.test(p)", description: "A digit" },
];

describe("evaluatePasswordPolicies (since 0.1.208)", () => {
  // WHY: the policy evaluation lived inside AsPasswordRules — a component of one's own had to
  // compile the rules again; it gets the same verdicts from the export.
  it("each policy with whether the password meets it; an empty password meets none", () => {
    expect(evaluatePasswordPolicies(policies, "abcdefgh")).toEqual([
      { description: "At least 8 characters", passed: true },
      { description: "A digit", passed: false },
    ]);
    expect(evaluatePasswordPolicies(policies, "").map((r) => r.passed)).toEqual([false, false]);
    expect(evaluatePasswordPolicies(undefined, "x")).toEqual([]);
  });

  // WHY: a broken rule must not break the list nor flood the console on every keystroke.
  it("a rule that throws is unmet, logged once", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      const broken = [{ rule: "(p) => p.nope.deeper", description: "Broken" }];
      expect(evaluatePasswordPolicies(broken, "a")).toEqual([
        { description: "Broken", passed: false },
      ]);
      evaluatePasswordPolicies(broken, "ab");
      expect(warn).toHaveBeenCalledTimes(1);
    } finally {
      warn.mockRestore();
    }
  });
});

describe("consentRule (since 0.1.208)", () => {
  const consents = [
    { id: "tos", text: "Terms", required: "Accept the terms" },
    { id: "news", text: "News" },
  ];

  // WHY: the required-consent rule lived inside AsConsentArray — a consent control of one's own
  // showed no consent error unless it rewrote the rule.
  it("a consent control of one's own validates with it", async () => {
    const Consents = markRaw(
      defineComponent({
        inheritAttrs: false,
        props: {
          model: { type: Object as PropType<{ value: string[] | undefined }>, required: true },
          path: { type: String, required: true },
        },
        setup(props) {
          const { error } = useAsField<string[]>({
            getValue: () => props.model.value ?? [],
            setValue: (v) => (props.model.value = v),
            rules: [consentRule(consents)],
            path: () => props.path,
          });
          return () => h("p", { class: "consent-error" }, error.value ?? "");
        },
      }),
    );
    const agreed = defineAnnotatedType("array").of(
      defineAnnotatedType().designType("string").$type,
    );
    agreed.annotate("ui.form.component" as keyof AtscriptMetadata, "consents" as never);
    const type = defineAnnotatedType("object").prop("agreed", agreed.$type)
      .$type as TAtscriptAnnotatedType;
    const formData = reactive(createFormData(type)) as { value: { agreed?: string[] } };
    const wrapper = mount(AsForm as any, {
      props: {
        def: createFormDef(type),
        formData,
        types: createDefaultTypes(),
        components: { consents: Consents },
      },
    });
    const shown = () => wrapper.find(".consent-error").text();

    expect(shown()).toBe("");
    await wrapper.find("form").trigger("submit");
    expect(shown()).toBe("Accept the terms");
    formData.value.agreed = ["news", "tos"];
    await nextTick();
    expect(shown()).toBe("");
  });

  // WHY: the rule reads the consent list when it runs — a list that arrives later still counts.
  it("takes a ref or a getter; true when every required consent is given", () => {
    const rule = consentRule(() => consents);
    expect(rule(undefined)).toBe("Accept the terms");
    expect(rule(["news"])).toBe("Accept the terms");
    expect(rule(["tos"])).toBe(true);
    expect(consentRule(undefined)(undefined)).toBe(true);
  });
});
