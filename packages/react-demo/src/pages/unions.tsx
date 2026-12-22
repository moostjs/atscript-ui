import { UnionsShowcaseForm } from "@atscript/vue-demo/src/client/pages/forms-demo/schemas/unions.as";
import { Showcase } from "../components/showcase";

export default function Page() {
  return (
    <Showcase
      type={UnionsShowcaseForm}
      name="unions"
      title="Unions / Variants"
      lead={
        <>
          Pure-literal, primitive, object, optional, discriminated, and array-of-union variations.
        </>
      }
    />
  );
}
