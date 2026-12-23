import { Link, useNavigate } from "react-router";
import { refreshMe } from "../api/me";
import { AccountWfForm } from "../components/demo-wf-form";

export default function Page() {
  const navigate = useNavigate();
  return (
    <div className="p-6 max-w-[520px]">
      <h1 className="text-lg font-semibold mb-4">Edit Profile</h1>
      <AccountWfForm
        name="api/profile/edit"
        submit="Save"
        busy="Saving…"
        onFinished={async () => {
          await refreshMe();
          await navigate("/");
        }}
      />
      <p className="mt-4 text-sm">
        <Link to="/profile/change-password" className="text-blue-600 underline">
          Change password
        </Link>
      </p>
    </div>
  );
}
