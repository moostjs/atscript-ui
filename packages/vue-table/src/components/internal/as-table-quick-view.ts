import { h, type FunctionalComponent, type Slots } from "vue";
import { quickViewParts } from "../../composables/quick-view-parts";
import { useTableContext } from "../../composables/use-table-state";

/**
 * The window of the quick view that `<AsTable>` and `<AsWindowTable>` bring: the app's
 * (`controls.quickView`), else ours with the `quick-view-*` slots of the table.
 *
 * @internal
 */
export const AsTableQuickView: FunctionalComponent<{ slots: Slots }> = ({ slots }) => {
  const { state, controls } = useTableContext();
  const own = controls.quickView;
  if (!state.quickViewMap.value || own === null) return undefined;
  // The cells ask for it.
  const window = own ?? quickViewParts.parts.value?.window;
  return (
    window &&
    h(window, null, {
      ...(slots["quick-view-content"] && { content: slots["quick-view-content"] }),
      ...(slots["quick-view-footer"] && { footer: slots["quick-view-footer"] }),
    })
  );
};
AsTableQuickView.props = ["slots"];
