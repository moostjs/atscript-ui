import { followFullNames } from "@atscript/ui-core/table";
import { useMountedUnit } from "./use-mounted-unit";

/**
 * Shows the whole of a name that is cut off, in a bubble with the class `as-name-bubble`: below a
 * mouse that rests, at the focus of the keyboard and at a long tap. The text has the attribute
 * `data-as-name`, what it belongs to, such as a row, `data-as-name-box`. For the whole page, however
 * many components call it.
 */
export function useAsFullNames(): void {
  useMountedUnit({ start: followFullNames });
}
