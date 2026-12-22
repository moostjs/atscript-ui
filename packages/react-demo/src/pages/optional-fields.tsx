import { OptionalFieldsForm } from "@atscript/vue-demo/src/client/pages/forms-demo/schemas/optional-fields.as";
import type { PageProps } from "../app";
import { modeOf, Showcase } from "../components/showcase";

export default function Page({ search }: PageProps) {
  return (
    <Showcase
      type={OptionalFieldsForm}
      name="optional-fields"
      title="Optional Fields"
      lead="Every field is optional: switch each on, edit it and unset it again."
      form={{ optionalMode: modeOf(search) }}
    />
  );
}
