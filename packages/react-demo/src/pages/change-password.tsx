import { useNavigate } from "react-router";
import { AccountWfForm } from "../components/demo-wf-form";

export default function Page() {
  const navigate = useNavigate();
  return (
    <div className="p-6 max-w-[520px]">
      <h1 className="text-lg font-semibold mb-4">Change Password</h1>
      <AccountWfForm
        name="api/security/change-password"
        submit="Update password"
        busy="Updating…"
        onFinished={() => void navigate("/profile")}
      />
    </div>
  );
}
