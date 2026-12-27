import { useState } from "react";
import { moveBrowserPresets } from "@atscript/react-table";

/** An app does this once after the sign-in. Here it is a button, to try it. */
export function MovePresets({ user }: { user: string }) {
  const [said, setSaid] = useState("");
  async function move() {
    try {
      const { moved, left } = await moveBrowserPresets({
        to: "/api/db/_presets",
        app: "vuedemo",
        user,
      });
      setSaid(`${moved} moved, ${left.length} left`);
    } catch (error) {
      setSaid((error as Error).message);
    }
  }
  return (
    <div className="flex items-center gap-$m mx-$l mb-$s text-callout">
      <button type="button" className="as-page-toolbar-btn" onClick={() => void move()}>
        Move views to the server
      </button>
      <span data-testid="moved-views" role="status">
        {said}
      </span>
    </div>
  );
}
