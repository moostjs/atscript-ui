import { GridLayoutForm } from "@atscript/vue-demo/src/client/pages/forms-demo/schemas/grid-layout.as";
import { Showcase } from "../components/showcase";

export default function Page() {
  return (
    <Showcase
      type={GridLayoutForm}
      name="grid-layout"
      title="Grid Layout"
      lead={
        <>
          Mixed col/row spans, aliases, two-arg responsive, and a nested grid that re-stacks below
          480px container width.
        </>
      }
    />
  );
}
