import { NestedOptionalsForm } from "@atscript/vue-demo/src/client/pages/forms-demo/schemas/nested-optionals.as";
import { Showcase } from "../components/showcase";

export default function Page() {
  return (
    <Showcase
      type={NestedOptionalsForm}
      name="nested-optionals"
      title="Nested Optional Structs"
      lead={<>Five cascading optional structs. Each "Add &lt;label&gt;" reveals the next level.</>}
    />
  );
}
