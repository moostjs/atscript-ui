import type { ReactNode } from "react";
import type { QuickViewContent } from "@atscript/ui-core/table";
import { useTracked } from "@atscript/react-form/reactivity";
import type { AsQuickViewProps } from "../as-quick-view";
import { useAsTableMaps } from "../../hooks";
import { quickViewParts } from "./quick-view-parts";

/** The parts of a table's quick view that an app gives. */
export interface QuickViewRenderProps {
  /** In the quick view, in place of the facts. */
  renderQuickViewContent?: ((view: QuickViewContent) => ReactNode) | undefined;
  /** In the quick view below the facts, once the record is there, beside the link to its page. */
  renderQuickViewFooter?: ((view: QuickViewContent) => ReactNode) | undefined;
}

/** The window of a table's `quickView`: the app's (`controls.quickView`), else ours. */
export function TableQuickView(props: AsQuickViewProps) {
  const own = useAsTableMaps().controls?.quickView;
  // The cells ask for it.
  const parts = useTracked(quickViewParts.parts);
  if (own === null) return null;
  const Window = own ?? parts?.window;
  return Window && <Window {...props} />;
}
