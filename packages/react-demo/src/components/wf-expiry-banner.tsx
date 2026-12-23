import { useEffect, useState } from "react";
import { on410 } from "@atscript/vue-demo/src/client/api/error-bus";

/** Says that the workflow of the page has expired, and opens the page anew. */
export function WfExpiryBanner() {
  const [visible, setVisible] = useState(false);
  useEffect(() => on410.on(() => setVisible(true)), []);
  if (!visible) return null;
  return (
    <div className="fixed top-0 inset-x-0 bg-yellow-100 border-b border-yellow-300 px-4 py-2 flex items-center gap-3 z-50">
      <span className="flex-1">Your workflow has expired.</span>
      <button type="button" className="underline" onClick={() => window.location.reload()}>
        Restart
      </button>
      <button
        type="button"
        className="opacity-70 hover:opacity-100"
        onClick={() => setVisible(false)}
      >
        Dismiss
      </button>
    </div>
  );
}
