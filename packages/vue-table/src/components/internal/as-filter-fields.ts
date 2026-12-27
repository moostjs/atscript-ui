import { h, type FunctionalComponent } from "vue";

/**
 * Around the fields of a filter bar that folds: an element without a box, hidden while it is folded,
 * so that a typed text and the message of a paste stay. Without `fold` there is none: the fields
 * stand in the row of the page.
 */
const AsFilterFields: FunctionalComponent<{ id: string; fold: string | undefined }> = (
  { id, fold },
  { slots },
) =>
  fold === undefined
    ? slots.default?.()
    : h("div", { id, class: "as-filters-fields", "data-fold": fold }, slots.default?.());
AsFilterFields.props = ["id", "fold"];

export default AsFilterFields;
