import type { ReactNode } from "react";
import type { TAtscriptAnnotatedType } from "@atscript/typescript/utils";
import {
  AsForm,
  useAsForm,
  useAsFormDef,
  type TAsFieldComponents,
  type TAsTypeComponents,
} from "@atscript/react-form";
import { BuilderProfile } from "@atscript/vue-demo/src/client/pages/forms-demo/schemas/custom-components-annotations.as";
import { BuiltinOverrideForm } from "@atscript/vue-demo/src/client/pages/forms-demo/schemas/custom-components-builtin.as";
import { DemoAddressCard } from "../components/custom/address-card";
import { DemoColorSwatch } from "../components/custom/color-swatch";
import { DemoContactCard } from "../components/custom/contact-card";
import { DemoGrowingTextarea } from "../components/custom/growing-textarea";
import { DemoNumberStepper } from "../components/custom/number-stepper";
import { DemoRgbPicker } from "../components/custom/rgb-picker";
import { DemoStarRating } from "../components/custom/star-rating";
import { DemoTagInput } from "../components/custom/tag-input";
import { DemoPage, FormPreview } from "../components/demo-page";
import { types } from "../components/showcase";

// A: every text of the form, without a word in the schema.
const textareas = { ...types, text: DemoGrowingTextarea };
// B: the fields that ask for it, by `@ui.form.type` and `@ui.form.component`.
const withBio = { ...types, bio: DemoGrowingTextarea };
const components: TAsFieldComponents = {
  stepper: DemoNumberStepper,
  stars: DemoStarRating,
  "color-swatch": DemoColorSwatch,
  "tag-input": DemoTagInput,
  "address-card": DemoAddressCard,
  "rgb-picker": DemoRgbPicker,
  "contact-card": DemoContactCard,
};

export default function Page() {
  return (
    <DemoPage
      title="Custom components"
      gap="gap-$xl"
      lead={
        <>
          Components of the app's own: for a built-in field type with the <code>types</code> map
          (Section A), and for single fields with <code>@ui.form.type</code> and{" "}
          <code>@ui.form.component</code> (Section B).
        </>
      }
    >
      <Section
        id="a"
        title="Section A — Built-in type override"
        type={BuiltinOverrideForm}
        types={textareas}
      >
        Every <code>text</code> field is a <code>DemoGrowingTextarea</code>.
      </Section>
      <Section
        id="b"
        title="Section B — Annotation-driven customizations"
        type={BuilderProfile}
        types={withBio}
        components={components}
      >
        Each field names its component; <code>displayName</code> has our <code>AsInput</code>.
      </Section>
    </DemoPage>
  );
}

function Section(props: {
  id: "a" | "b";
  title: string;
  type: TAtscriptAnnotatedType;
  types: TAsTypeComponents;
  components?: TAsFieldComponents;
  children: ReactNode;
}) {
  const { id, title } = props;
  const { def, formData } = useAsFormDef(props.type);
  const form = useAsForm({
    def,
    formData,
    firstValidation: "on-submit",
    onSubmit: (data) => console.log(`${title} submitted:`, data),
  });
  return (
    <section className="flex flex-col gap-$m">
      <div className="flex flex-col gap-$xxs">
        <h2 className="text-h5 m-0">{title}</h2>
        <p className="text-callout text-current-muted m-0">{props.children}</p>
      </div>
      <AsForm
        form={form}
        types={props.types}
        components={props.components}
        hideRootTitle
        data-testid={`custom-components-section-${id}-form`}
      />
      <FormPreview
        form={form}
        className=""
        title={`Section ${id.toUpperCase()} · model preview`}
        testId={`custom-components-section-${id}-preview`}
      />
    </section>
  );
}
