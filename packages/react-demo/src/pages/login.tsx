import { Link, useNavigate } from "react-router";
import { ONLINE_NOTE } from "@atscript/vue-demo/src/online";
import { refreshMe } from "../api/me";
import { AccountCard } from "../components/account-card";
import { AccountWfForm } from "../components/demo-wf-form";

const demos: [to: string, icon: string, title: string, description: string][] = [
  [
    "/forms-demo",
    "i-ph:list-checks",
    "Forms",
    "Arrays, unions, dates, grid layouts, validation and more.",
  ],
  [
    "/wf-demo",
    "i-ph:flow-arrow",
    "Workflows",
    "Redirects, branching, multi-step, outlets, finishers.",
  ],
];

export default function Page() {
  const navigate = useNavigate();
  return (
    <div className="min-h-screen grid place-items-center layer-1 py-$xl">
      <div className="flex flex-col items-center gap-$l w-full max-w-[640px] px-$m">
        <AccountCard title="AtShop — Sign In" className="w-full max-w-[480px] min-w-[320px]">
          {ONLINE_NOTE && (
            <p className="text-callout text-current/60 m-0" data-testid="online-note">
              {ONLINE_NOTE}
            </p>
          )}
          <AccountWfForm
            name="api/auth/login"
            submit="Sign In"
            busy="Signing in…"
            onFinished={async () => {
              await refreshMe();
              await navigate("/");
            }}
          />
          <p className="text-callout text-current/60 m-0">
            No account?{" "}
            <Link to="/register" className="scope-primary text-current-hl underline">
              Register
            </Link>
          </p>
        </AccountCard>
        <section className="flex flex-col items-center gap-$s w-full">
          <p className="as-demo-eyebrow">Explore the demos · no auth required</p>
          <div className="as-demo-grid">
            {demos.map(([to, icon, title, description]) => (
              <Link key={to} to={to} className="as-demo-card">
                <div className="as-demo-card-head">
                  <span className="as-demo-card-icon">
                    <span className={icon} aria-hidden="true" />
                  </span>
                  <h2 className="as-demo-card-title">{title}</h2>
                  <span className="as-demo-card-arrow" aria-hidden="true" />
                </div>
                <p className="as-demo-card-desc">{description}</p>
              </Link>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
