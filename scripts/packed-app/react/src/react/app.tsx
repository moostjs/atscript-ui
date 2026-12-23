import {
  AsForm,
  createDefaultTypes,
  useAsFormDef,
  type TAsComponentProps,
} from "@atscript/react-form";
import { AsTable, AsTableRoot } from "@atscript/react-table";
import { Contact } from "../contact.as";
import { columns, contact, rows } from "../data";

const types = createDefaultTypes();
const components = { stars: Stars };

function Stars({ value }: TAsComponentProps<number>) {
  return <p>{"*".repeat(value ?? 0)}</p>;
}

export function App() {
  const { def, formData } = useAsFormDef(Contact, { value: contact() });
  return (
    <main>
      <AsForm
        def={def}
        formData={formData}
        types={types}
        components={components}
        onSubmit={(data) => console.log(`submitted ${data.name}`)}
      />
      <AsTableRoot rows={rows} columns={columns}>
        <AsTable />
      </AsTableRoot>
    </main>
  );
}
