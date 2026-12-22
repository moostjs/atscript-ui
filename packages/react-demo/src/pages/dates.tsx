import { DatesShowcaseForm } from "@atscript/vue-demo/src/client/pages/forms-demo/schemas/dates.as";
import { Showcase } from "../components/showcase";

export default function Page() {
  return (
    <Showcase
      type={DatesShowcaseForm}
      name="dates"
      title="Dates"
      lead={
        <>
          Date, datetime, and time inputs — string vs epoch-ms storage, optional/required, tuple
          range, array of dates.
        </>
      }
    />
  );
}
