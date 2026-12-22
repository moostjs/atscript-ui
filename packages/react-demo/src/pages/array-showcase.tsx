import { ArrayShowcaseForm } from "@atscript/vue-demo/src/client/pages/forms-demo/schemas/array-showcase.as";
import { Showcase } from "../components/showcase";

export default function Page() {
  return (
    <Showcase
      type={ArrayShowcaseForm}
      name="array-showcase"
      title="Array Showcase"
      lead={<>Optional and required arrays of primitives and objects, plus a nested array.</>}
    />
  );
}
