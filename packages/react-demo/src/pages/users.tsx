import { Link } from "react-router";

/** The place of the table of the users. */
export default function Page() {
  return (
    <div className="flex-1 overflow-y-auto p-$l">
      <h1 className="as-page-title mb-$m">Users</h1>
      <Link to="/users/invite" className="underline">
        Invite user
      </Link>
    </div>
  );
}
