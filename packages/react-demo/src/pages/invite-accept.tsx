import { useState, useSyncExternalStore } from "react";
import { useNavigate, useParams } from "react-router";
import { refreshMe } from "../api/me";
import { AccountWfForm } from "../components/demo-wf-form";

/** Named, because the path of the page has the token of the link in it. */
const RUN_KEY = "wf:invite-accept";

/** Only the browser knows it: `undefined` until then. Without a run or a link there is no invitation. */
function useHasRun(link: string | undefined): boolean | undefined {
  const saved = useSyncExternalStore(never, savedRun, () => undefined);
  // Read once: the end of the run removes it, and the page stays as it is until it is left.
  const [hasRun, setHasRun] = useState(link ? true : undefined);
  if (hasRun === undefined && saved !== undefined) setHasRun(saved);
  return hasRun;
}

const never = () => () => {};

function savedRun(): boolean {
  try {
    return sessionStorage.getItem(RUN_KEY) !== null;
  } catch {
    return false;
  }
}

export default function Page() {
  const navigate = useNavigate();
  // The server may renew the token of the link, which then leaves the address for the storage of
  // this tab: `persistToken` saves the run, a reload resumes it.
  const { token } = useParams();
  const [link] = useState(token);
  const hasRun = useHasRun(link);
  return (
    <div className="min-h-screen grid place-items-center layer-1">
      <div className="flex flex-col gap-$s min-w-[360px] p-$l layer-0 border-1 rounded-r2 shadow-popup">
        <div className="flex flex-col items-center gap-$xs mb-$s">
          <img src="/logo.svg" alt="AtShop" className="w-12 h-12" />
          <h1 className="text-lg font-700 m-0">Accept invitation</h1>
          <p className="scope-grey font-mono text-callout font-600 tracking-[0.14em] uppercase text-current/60 m-0">
            atscript-ui demo
          </p>
        </div>
        {hasRun === false && (
          <p className="p-4 text-sm opacity-60 m-0">
            No invitation to accept here. Open the link from your invitation email.
          </p>
        )}
        {hasRun && (
          <AccountWfForm
            name="api/users/invite"
            submit="Accept & sign in"
            busy="Accepting…"
            wait="Loading invite…"
            initialToken={link}
            persistToken="session"
            persistTokenKey={RUN_KEY}
            onLinkUsed={() => void navigate("/invite", { replace: true })}
            onFinished={async () => {
              await refreshMe();
              // Back does not return to the invitation.
              await navigate("/", { replace: true });
            }}
            onError={({ status }) => {
              if (status === 410) alert("Invite link has expired. Ask an admin for a new one.");
            }}
            // No way to start over from here: without its link there is no invitation.
            renderWfError={({ error, retry, expired }) => (
              <div className="p-4 text-red-600 text-sm" role="alert">
                <p>{error.message ?? "Error"}</p>
                {!expired && (
                  <button type="button" className="mt-2 underline" onClick={() => void retry()}>
                    Retry
                  </button>
                )}
              </div>
            )}
          />
        )}
      </div>
    </div>
  );
}
