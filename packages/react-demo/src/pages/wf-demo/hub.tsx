import { Link } from "react-router";
import { DarkToggle } from "../../components/dark-toggle";

const variations: [path: string, title: string, description: string, badge: string][] = [
  [
    "finish-immediate",
    "Immediate redirect",
    "The finish screen redirects at once, with the router the app hands to `navigate`.",
    "trigger: immediate",
  ],
  [
    "finish-auto",
    "Auto redirect (countdown + skip)",
    "A countdown to the redirect; the button skips it.",
    "trigger: auto",
  ],
  [
    "finish-manual",
    "Manual choice (primary + options)",
    "The user picks the outcome. Enter presses the primary button.",
    "trigger: manual",
  ],
  [
    "finish-data",
    "Terminal data payload",
    "The page renders the data of the result itself, with `renderWfFinished`.",
    "shape: data",
  ],
  ["finish-message", "Message-only finish", "A banner, and nothing to do next.", "shape: message"],
  [
    "finish-aborted",
    "Abortable form (cancel action)",
    "Two ends: the form is sent, or its Cancel button ends the run.",
    "shape: aborted",
  ],
  [
    "multi-step",
    "Multi-step (3 rounds)",
    "Three forms, one after the other.",
    "pattern: multi-step",
  ],
  [
    "validation-errors",
    "Server-side validation errors",
    "The server sends the same form back with an error; what the user entered stays.",
    "pattern: validation",
  ],
  [
    "outlet-pause",
    "Outlet pause (check your email)",
    "The run goes on elsewhere, with a link in an email.",
    "pattern: outlet",
  ],
  [
    "qr-and-copy",
    "QR code + copy field",
    "Values of the server, shown with AsQrCode and AsCopy.",
    "components: qr+copy",
  ],
  [
    "passkey-refused",
    "Passkey the server refuses",
    "A new challenge after each; after three from the autofill there is the button alone.",
    "components: passkey",
  ],
  [
    "own-components",
    "No UI of ours",
    "A workflow with the hooks alone and markup of the app.",
    "pattern: hooks",
  ],
];

export default function Page() {
  return (
    <div className="min-h-screen layer-1">
      <div className="max-w-3xl mx-auto p-$l flex flex-col gap-$l">
        <header className="flex flex-col gap-$xs">
          <div className="flex items-center justify-between gap-$s">
            <p className="font-mono text-callout font-600 tracking-[0.14em] uppercase text-current/60 m-0">
              atscript-ui · workflows demo
            </p>
            <DarkToggle />
          </div>
          <h1 className="text-h1 m-0">Workflow variations</h1>
          <p className="text-body text-current-muted m-0">
            Each runs a workflow of the server and shows one way it goes on or ends.
          </p>
          <Link to="/login" className="text-callout text-current/60 underline mt-$xs self-start">
            ← back to sign-in
          </Link>
        </header>
        <ul className="flex flex-col gap-$s p-0 list-none m-0">
          {variations.map(([path, title, description, badge]) => (
            <li key={path}>
              <Link
                to={`/wf-demo/${path}`}
                className="layer-0 border-1 rounded-r2 p-$m flex items-start gap-$m cursor-pointer hover:bg-current/5"
              >
                <div className="flex-1 flex flex-col gap-$xxs">
                  <h3 className="text-body-l font-600 m-0">{title}</h3>
                  <p className="text-callout text-current-muted m-0">{description}</p>
                </div>
                <span className="scope-primary font-mono text-[10px] uppercase tracking-wider px-$xs py-[2px] rounded-base text-current-hl bg-current/10">
                  {badge}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
