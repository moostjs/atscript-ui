import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { AccountWfForm } from "../components/demo-wf-form";

export default function Page() {
  const [sent, setSent] = useState(false);
  return (
    <div className="flex-1 overflow-y-auto">
      <div className="as-page-narrow">
        <div className="as-page-eyebrow">atscript-ui demo · Users</div>
        <h1 className="as-page-title">Invite user</h1>
        {sent ? (
          <Sent />
        ) : (
          <AccountWfForm
            name="api/users/invite"
            submit="Send invite"
            busy="Sending…"
            onFinished={() => setSent(true)}
          />
        )}
      </div>
    </div>
  );
}

function Sent() {
  const navigate = useNavigate();
  useEffect(() => {
    const timer = setTimeout(() => void navigate("/users"), 1500);
    return () => clearTimeout(timer);
  }, [navigate]);
  return (
    <div className="flex items-center gap-$s p-$m border-1 rounded-base scope-good layer-0 text-callout">
      <span className="i-ph:check-circle text-[1.25em]" aria-hidden="true" />
      <span>Invite sent — the invitee will receive a magic link. Redirecting…</span>
    </div>
  );
}
