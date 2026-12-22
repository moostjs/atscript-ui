import { MeasurementsOptionalForm } from "@atscript/vue-demo/src/client/pages/forms-demo/schemas/measurements-optional.as";
import type { PageProps } from "../app";
import { modeOf, Showcase } from "../components/showcase";

export default function Page({ search }: PageProps) {
  return (
    <Showcase
      type={MeasurementsOptionalForm}
      name="measurements-optional"
      title="Optional numeric inputs — placeholder-init"
      lead="Every field is optional: switch each on, edit it and unset it again."
      form={{ optionalMode: modeOf(search) }}
    />
  );
}
