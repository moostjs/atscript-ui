import { MeasurementsForm } from "@atscript/vue-demo/src/client/pages/forms-demo/schemas/measurements.as";
import { Showcase } from "../components/showcase";

export default function Page() {
  return (
    <Showcase
      type={MeasurementsForm}
      name="measurements"
      title="Numeric inputs showcase"
      lead={
        <>
          Thirteen-case matrix exercising the number and decimal inputs across static and dynamic
          adornments. Change the <strong>Currency</strong> or the <strong>Unit</strong> to see the
          rows that follow it.
        </>
      }
    />
  );
}
