import { useParams } from "react-router";
import { getDemoTable } from "@atscript/vue-demo/src/client/domain/tables";
import { TablePage } from "../tables/table-page";

export default function Page() {
  const { table = "" } = useParams();
  return <TablePage key={table} path={table} label={getDemoTable(table)?.label ?? table} />;
}
