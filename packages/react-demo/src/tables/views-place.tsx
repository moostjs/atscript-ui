import { useState } from "react";
import { moveBrowserPresets } from "@atscript/react-table";
import { setViewsMoved } from "@atscript/vue-demo/src/client/domain/views-place";

interface ViewsPlaceProps {
  user: string;
  isMoved: boolean;
  onChange: (isMoved: boolean) => void;
}

/**
 * An app does this once, after the sign-in and before the first table. Here it is a button, and the
 * table stays on the page: its `preset` has a `url` in the place of the `store` then.
 */
export function ViewsPlace({ user, isMoved, onChange }: ViewsPlaceProps) {
  const [said, setSaid] = useState("");
  function place(onServer: boolean) {
    setViewsMoved(onServer);
    onChange(onServer);
  }
  async function move() {
    try {
      const { moved, left } = await moveBrowserPresets({
        to: "/api/db/_presets",
        app: "vuedemo",
        user,
      });
      setSaid(`${moved} moved, ${left.length} left`);
      if (left.length === 0) place(true);
    } catch (error) {
      setSaid((error as Error).message);
    }
  }
  function back() {
    setSaid("");
    place(false);
  }
  return (
    <div className="flex flex-wrap items-center gap-$m mx-$l mb-$s text-callout">
      <span data-testid="views-place">
        {isMoved ? "Saved views: on the server." : "Saved views: in this browser alone."}
      </span>
      <button
        type="button"
        className="as-page-toolbar-btn"
        onClick={isMoved ? back : () => void move()}
      >
        {isMoved ? "Save in the browser again" : "Move views to the server"}
      </button>
      <span data-testid="moved-views" role="status">
        {said}
      </span>
    </div>
  );
}
