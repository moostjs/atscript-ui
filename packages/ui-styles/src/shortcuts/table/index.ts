import { mergeVunorShortcuts } from "vunor/theme";
import { asActionFormShortcuts } from "./as-action-form";
import { asAddListShortcuts } from "./as-add-list";
import { asAnalyticalTableShortcuts } from "./as-analytical-table";
import { asCellShortcuts } from "./as-cell";
import { asChartShortcuts } from "./as-chart";
import { asChosenListShortcuts } from "./as-chosen-list";
import { asColumnMenuShortcuts } from "./as-column-menu";
import { asConfigDialogShortcuts } from "./as-config-dialog";
import { asConfigTabShortcuts } from "./as-config-tab";
import { asConfirmDialogShortcuts } from "./as-confirm-dialog";
import { asExportButtonShortcuts } from "./as-export-button";
import { asExportDialogShortcuts } from "./as-export-dialog";
import { asFilterDialogShortcuts } from "./as-filter-dialog";
import { asFilterFieldShortcuts } from "./as-filter-field";
import { asFiltersShortcuts } from "./as-filters";
import { asFpillShortcuts } from "./as-fpill";
import { asGroupingShortcuts } from "./as-grouping";
import { asKpisShortcuts } from "./as-kpis";
import { asNameBubbleShortcuts } from "./as-name-bubble";
import { asOfflineNoteShortcuts } from "./as-offline-note";
import { asOrderableListShortcuts } from "./as-orderable-list";
import { asPageShortcuts } from "./as-page";
import { asPresetDialogShortcuts } from "./as-preset-dialog";
import { asPresetPickerShortcuts } from "./as-preset-picker";
import { asQuickViewShortcuts } from "./as-quick-view";
import { asResidualFilterShortcuts } from "./as-residual-filter";
import { asRowActionsShortcuts } from "./as-row-actions";
import { asSelectionBannerShortcuts } from "./as-selection-banner";
import { asSorterShortcuts } from "./as-sorter";
import { asStepperShortcuts } from "./as-stepper";
import { asStatusShortcuts } from "./as-status";
import { asTableActionsShortcuts } from "./as-table-actions";
import { asTableShortcuts } from "./as-table";
import { asWindowScrollbarShortcuts } from "./as-window-scrollbar";
import { asWindowSkeletonShortcuts } from "./as-window-skeleton";
import { asWindowTableShortcuts } from "./as-window-table";
import { asRefPickerShortcuts } from "./as-ref-picker";
import { asValueHelpDialogShortcuts } from "./as-value-help-dialog";

export {
  asActionFormShortcuts,
  asAddListShortcuts,
  asAnalyticalTableShortcuts,
  asCellShortcuts,
  asChartShortcuts,
  asChosenListShortcuts,
  asColumnMenuShortcuts,
  asConfigDialogShortcuts,
  asConfigTabShortcuts,
  asConfirmDialogShortcuts,
  asExportButtonShortcuts,
  asExportDialogShortcuts,
  asFilterDialogShortcuts,
  asFilterFieldShortcuts,
  asFiltersShortcuts,
  asFpillShortcuts,
  asGroupingShortcuts,
  asKpisShortcuts,
  asNameBubbleShortcuts,
  asOfflineNoteShortcuts,
  asOrderableListShortcuts,
  asPageShortcuts,
  asPresetDialogShortcuts,
  asPresetPickerShortcuts,
  asQuickViewShortcuts,
  asResidualFilterShortcuts,
  asRowActionsShortcuts,
  asSelectionBannerShortcuts,
  asSorterShortcuts,
  asStepperShortcuts,
  asStatusShortcuts,
  asTableActionsShortcuts,
  asTableShortcuts,
  asWindowScrollbarShortcuts,
  asWindowSkeletonShortcuts,
  asWindowTableShortcuts,
  asRefPickerShortcuts,
  asValueHelpDialogShortcuts,
};

export const tableShortcuts = mergeVunorShortcuts([
  asTableShortcuts,
  asCellShortcuts,
  asPageShortcuts,
  asFpillShortcuts,
  asChosenListShortcuts,
  asColumnMenuShortcuts,
  asPresetPickerShortcuts,
  asPresetDialogShortcuts,
  asFilterDialogShortcuts,
  asFilterFieldShortcuts,
  asFiltersShortcuts,
  asResidualFilterShortcuts,
  asConfigDialogShortcuts,
  asConfigTabShortcuts,
  asConfirmDialogShortcuts,
  asActionFormShortcuts,
  asOrderableListShortcuts,
  asRowActionsShortcuts,
  asSelectionBannerShortcuts,
  asSorterShortcuts,
  asStepperShortcuts,
  asStatusShortcuts,
  asTableActionsShortcuts,
  asWindowTableShortcuts,
  asWindowSkeletonShortcuts,
  asWindowScrollbarShortcuts,
  asValueHelpDialogShortcuts,
  asRefPickerShortcuts,
  asAddListShortcuts,
  asAnalyticalTableShortcuts,
  asGroupingShortcuts,
  asKpisShortcuts,
  asNameBubbleShortcuts,
  asOfflineNoteShortcuts,
  asExportButtonShortcuts,
  asExportDialogShortcuts,
  asChartShortcuts,
  asQuickViewShortcuts,
]);
