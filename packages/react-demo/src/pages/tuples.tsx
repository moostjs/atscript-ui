import { TuplesShowcaseForm } from "@atscript/vue-demo/src/client/pages/forms-demo/schemas/tuples.as";
import { Showcase } from "../components/showcase";

export default function Page() {
  return (
    <Showcase
      type={TuplesShowcaseForm}
      name="tuples"
      title="Tuples"
      lead={
        <>Fixed-length, position-typed tuples — required auto-fill, optional empty placeholder.</>
      }
    />
  );
}
