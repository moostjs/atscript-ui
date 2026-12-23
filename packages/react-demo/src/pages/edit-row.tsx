import { useParams } from "react-router";
import { EditPage } from "../tables/edit-page";

export default function Page() {
  const { table = "", id = "" } = useParams();
  return <EditPage key={`${table}/${id}`} tablePath={table} id={id} />;
}
