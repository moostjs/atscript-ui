import { EventRegistration } from "@atscript/vue-demo/src/client/pages/forms-demo/schemas/dynamic-form.as";
import { Showcase } from "../components/showcase";

export default function Page() {
  return (
    <Showcase
      type={EventRegistration}
      name="dynamic-form"
      title="Dynamic fn-driven props"
      lead={
        <>
          Every prop on this form is driven by a different <code>@ui.form.fn.*</code> annotation:
          type into a field and watch the others follow.
        </>
      }
      form={{ testId: "dynamic-form", hideRootTitle: false }}
    />
  );
}
