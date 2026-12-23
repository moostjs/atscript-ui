import { Link } from "react-router";

export default function Page() {
  return (
    <div className="flex-1 overflow-y-auto p-$l">
      <div className="as-page-eyebrow">atscript-ui demo</div>
      <h1 className="as-page-title mb-$m">Dashboard</h1>
      <ul className="flex flex-col gap-$xs p-0 m-0 list-none">
        <li>
          <Link to="/forms-demo" className="underline">
            Forms demo
          </Link>
        </li>
        <li>
          <Link to="/wf-demo" className="underline">
            Workflows demo
          </Link>
        </li>
      </ul>
    </div>
  );
}
