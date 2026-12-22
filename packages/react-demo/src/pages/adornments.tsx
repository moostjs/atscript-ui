import { AdornmentsMatrix } from "@atscript/vue-demo/src/client/pages/forms-demo/schemas/adornments.as";
import { Showcase } from "../components/showcase";

export default function Page() {
  return (
    <Showcase
      type={AdornmentsMatrix}
      name="adornments"
      title="Adornments matrix"
      lead={
        <>
          Every input type × every prefix/suffix × icon/text adornment combination. Visual reference
          for <code>@ui.form.prefix.icon</code> / <code>suffix.icon</code>.
        </>
      }
    />
  );
}
