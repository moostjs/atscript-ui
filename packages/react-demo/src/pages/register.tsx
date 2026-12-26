import { Link, useNavigate } from "react-router";
import { ONLINE_NOTE } from "@atscript/vue-demo/src/online";
import { refreshMe } from "../api/me";
import { AccountCard } from "../components/account-card";
import { AccountWfForm } from "../components/demo-wf-form";

export default function Page() {
  const navigate = useNavigate();
  return (
    <div className="min-h-screen grid place-items-center layer-1">
      <AccountCard title="AtShop — Register">
        {ONLINE_NOTE && <p className="text-callout text-current/60 m-0">{ONLINE_NOTE}</p>}
        <AccountWfForm
          name="api/auth/register"
          submit="Submit"
          busy="Submitting…"
          onFinished={async () => {
            await refreshMe();
            await navigate("/");
          }}
        />
        <p className="text-callout text-current/60 m-0">
          Already have an account?{" "}
          <Link to="/login" className="scope-primary text-current-hl underline">
            Sign in
          </Link>
        </p>
      </AccountCard>
    </div>
  );
}
