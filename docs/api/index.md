---
description: The packages of Atscript UI, which one has what, and an alphabetical list of all exports with a link to each.
outline: 2
---

# API Reference

Pages by package, with the signature, the options and the limits of every export.

## For the page

| What you build | Vue                                                                                              | React                                                                                                  |
| -------------- | ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------ |
| Forms          | [@atscript/vue-form](/api/vue-form), and [helpers for your own controls](/api/vue-form-controls) | [@atscript/react-form](/api/react-form), and [helpers for your own controls](/api/react-form-controls) |
| Tables         | [@atscript/vue-table](/api/vue-table), and [its state and composables](/api/vue-table-state)     | [@atscript/react-table](/api/react-table), and [its state and hooks](/api/react-table-state)           |
| Workflows      | [@atscript/vue-wf](/api/vue-wf)                                                                  | [@atscript/react-wf](/api/react-wf)                                                                    |
| Sign-in        | [@atscript/vue-aooth](/api/vue-aooth)                                                            | [@atscript/react-aooth](/api/react-aooth)                                                              |

[@atscript/ui-styles](/api/ui-styles) has the look of all of them.

## For the server

- [@atscript/moost-wf](/api/moost-wf): workflows with forms
- [@atscript/moost-ui-presets](/api/moost-ui-presets): saved views and settings of the user

## Functions for both

They need no framework, so they work on a server too.

- [@atscript/ui](/api/ui): the plugin for `.as` files, and by subject: [forms](/api/ui-forms), [tables and routes](/api/ui-tables), [value help](/api/ui-value-help), [values and texts](/api/ui-values), [clients](/api/ui-clients)
- [@atscript/ui-table](/api/ui-table): filters, queries, export, and by subject: [the table in the address](/api/ui-table-url), [saved views](/api/ui-table-presets)
- [@atscript/ui-fns](/api/ui-fns): the functions in a type, `@ui.form.fn.…`

## To look something up

- [Messages & Error Codes](/api/errors): what a message means, and what to do
- [UI Text Codes](/api/ui-text-codes): the built-in texts, for a translation
- Annotations [for forms](/forms/annotations) and [for tables](/tables/annotations)

Install all packages of Atscript UI in the same version. An import path that is not on these pages can change with every release.

## All exports {#a-z}

What only an adapter for another framework needs is not in this list: it stands at the end of each page.

<!-- generated -->

### A

[`abortWf`](/api/moost-wf#finishwf) ·
`ActionBuckets` ([Vue](/api/vue-table-state), [React](/api/react-table-state)) ·
[`ActionFormRequest`](/api/react-table-state) (React) ·
[`ActionFormState`](/api/vue-table-state#action-form) (Vue) ·
[`ActionGate`](/api/react-table-state) (React) ·
`actionIdentifiers` ([Vue](/api/vue-table-state), [React](/api/react-table-state)) ·
[`ActionMenuItem`](/api/react-table-state) (React) ·
`ActionQueryTarget` ([Vue](/api/vue-table-state), [React](/api/react-table-state)) ·
`ActionResult` ([Vue](/api/vue-table-state#usetableactions), [React](/api/react-table-state#usetableactions)) ·
`ActionSelectionTarget` ([Vue](/api/vue-table-state#usetableactions), [React](/api/react-table-state#usetableactions)) ·
[`ActionsLevel`](/api/react-table-state) (React) ·
[`ActionTriggerOpts`](/api/vue-table-state#usetableactions) (Vue) ·
[`actionTriggerProps`](/api/react-table-state#action-props) (React) ·
[`ActionVerdict`](/api/react-table-state) (React) ·
`ActivePresetView` ([Vue](/api/vue-table-state), [React](/api/react-table-state)) ·
`AddableField` ([Vue](/api/vue-table-state#useasgroupingbar), [React](/api/react-table-state#useasgroupingbar)) ·
[`addTag`](/api/ui-forms#list-keys) ·
`AllRowsRow` ([Vue](/api/vue-table-state#usetablegroups), [React](/api/react-table-state#usetablegroups)) ·
[`allShortcuts`](/api/ui-styles#shortcuts) ·
[`amountErrors`](/api/ui-forms#amounterrors) ·
[`aoothShortcuts`](/api/ui-styles#shortcuts) ·
[`APP_CONF_PREFIX`](/api/ui-table-presets#presets-id-helpers) ·
[`AppConfData`](/api/ui-table-presets#presets-application-types) ·
[`appConfId`](/api/ui-table-presets#presets-id-helpers) ·
[`applyFormChanges`](/api/ui-forms#applyformchanges) ·
[`applyGroupingUrl`](/api/ui-table-url#readgroupingurl) ·
`applyRowsGate` ([Vue](/api/vue-table-state), [React](/api/react-table-state)) ·
`ApplyUrlQueryOptions` ([Vue](/api/vue-table-state), [React](/api/react-table-state)) ·
[`AppPrefsClient`](/api/ui-table-presets#appprefsclient) ·
[`AppPrefsClientConfig`](/api/ui-table-presets#appprefsclient) ·
[`AppPrefsLoadResult`](/api/ui-table-presets#appprefsclient) ·
[`arrangeText`](/api/ui-values#arrangetext) ·
[`arraysEqual`](/api/ui-table#utilities) ·
[`AS_PRESETS_APP`](/api/vue-table#as-presets-app) (Vue) ·
[`AS_UI_MESSAGES`](/api/ui-values#as-ui-messages) ·
`AsAction` ([Vue](/api/vue-form#asaction), [React](/api/react-form#asaction)) ·
`AsActionFormDialog` ([Vue](/api/vue-table#default-parts), [React](/api/react-table#default-parts)) ·
[`asActionFormShortcuts`](/api/ui-styles#by-component) ·
[`AsActionFormState`](/api/react-table-state#action-form) (React) ·
[`AsActionInvokeOptions`](/api/react-table-state#usetableactions) (React) ·
[`asActionShortcuts`](/api/ui-styles#by-component) ·
[`AsActionTriggerOptions`](/api/react-table-state#usetableactions) (React) ·
[`AsActionTriggers`](/api/react-table-state#useasrowactions) (React) ·
[`asAddListShortcuts`](/api/ui-styles#by-component) ·
`AsAnalyticalTable` ([Vue](/api/vue-table#asanalyticaltable), [React](/api/react-table#asanalyticaltable)) ·
[`asAnalyticalTableShortcuts`](/api/ui-styles#by-component) ·
`AsArray` ([Vue](/api/vue-form#fields), [React](/api/react-form#fields)) ·
[`AsArrayRow`](/api/react-form#useasarray) (React) ·
[`asArrayShortcuts`](/api/ui-styles#by-component) ·
[`AsBaseUnoConfigOptions`](/api/ui-styles#createasbaseunoconfig) ·
`AsCellArray` ([Vue](/api/vue-table#createdefaultcelltypes), [React](/api/react-table#createdefaultcelltypes)) ·
[`AsCellComponent`](/api/react-table#createdefaultcelltypes) (React) ·
[`AsCellComponentProps`](/api/react-table#ascellcomponentprops) (React) ·
`AsCellDate` ([Vue](/api/vue-table#createdefaultcelltypes), [React](/api/react-table#createdefaultcelltypes)) ·
`AsCellJson` ([Vue](/api/vue-table#createdefaultcelltypes), [React](/api/react-table#createdefaultcelltypes)) ·
[`AsCellLocaleProvider`](/api/react-table#ascelllocaleprovider) (React) ·
`AsCellNumber` ([Vue](/api/vue-table#createdefaultcelltypes), [React](/api/react-table#createdefaultcelltypes)) ·
[`AsCells`](/api/react-table#definecells) (React) ·
[`asCellShortcuts`](/api/ui-styles#by-component) ·
[`AsCellState`](/api/react-table#ascellcomponentprops) (React) ·
[`AsCellTypeComponents`](/api/react-table#createdefaultcelltypes) (React) ·
`AsCellUnion` ([Vue](/api/vue-table#createdefaultcelltypes), [React](/api/react-table#createdefaultcelltypes)) ·
[`AsCellView`](/api/react-table-state#useasrowcells) (React) ·
`AsChart` ([Vue](/api/vue-table#aschart), [React](/api/react-table#aschart)) ·
`AsChartBars` ([Vue](/api/vue-table#default-parts), [React](/api/react-table#default-parts)) ·
`AsChartColumns` ([Vue](/api/vue-table#default-parts), [React](/api/react-table#default-parts)) ·
`AsChartDrawingProps` ([Vue](/api/vue-table#tastablecontrols), [React](/api/react-table#aschart)) ·
[`AsChartHeadState`](/api/react-table#aschart) (React) ·
`AsChartLine` ([Vue](/api/vue-table#default-parts), [React](/api/react-table#default-parts)) ·
`AsChartPie` ([Vue](/api/vue-table#default-parts), [React](/api/react-table#default-parts)) ·
[`asChartShortcuts`](/api/ui-styles#by-component) ·
`AsCheckbox` ([Vue](/api/vue-form#fields), [React](/api/react-form#fields)) ·
[`asCheckboxRadioShortcuts`](/api/ui-styles#by-component) ·
[`asChosenListShortcuts`](/api/ui-styles#by-component) ·
`AsCollapsible` ([Vue](/api/vue-form#ascollapsible), [React](/api/react-form#ascollapsible)) ·
[`asCollapsibleShortcuts`](/api/ui-styles#by-component) ·
`AsColumnMenu` ([Vue](/api/vue-table#default-parts), [React](/api/react-table#default-parts)) ·
[`AsColumnMenuProps`](/api/react-table#astablecontrols) (React) ·
[`asColumnMenuShortcuts`](/api/ui-styles#by-component) ·
[`AsColumnMenuState`](/api/react-table-state) (React) ·
[`AsComponentName`](/api/ui-styles) ·
[`AsComponentProps`](/api/react-form#ascomponentprops-v) (React) ·
[`AsConditionKeys`](/api/react-table-state) (React) ·
`AsConfigDialog` ([Vue](/api/vue-table#default-parts), [React](/api/react-table#default-parts)) ·
[`asConfigDialogShortcuts`](/api/ui-styles#by-component) ·
[`asConfigTabShortcuts`](/api/ui-styles#by-component) ·
`AsConfirmDialog` ([Vue](/api/vue-table-state#usetable), [React](/api/react-table#default-parts)) ·
[`asConfirmDialogShortcuts`](/api/ui-styles#by-component) ·
`AsConsentArray` ([Vue](/api/vue-aooth#component-asconsentarray), [React](/api/react-aooth#asconsentarray)) ·
`AsConsentArrayItem` ([Vue](/api/vue-aooth#component-asconsentarray), [React](/api/react-aooth#asconsentarray)) ·
[`AsConsentArrayRow`](/api/react-aooth#useasconsentarray) (React) ·
[`asConsentArrayShortcuts`](/api/ui-styles#by-component) ·
[`AsControlsOf`](/api/react-table-state) (React) ·
`AsCopy` ([Vue](/api/vue-aooth#component-ascopy), [React](/api/react-aooth#ascopy)) ·
[`AsCopyProps`](/api/react-aooth) (React) ·
[`asCopyShortcuts`](/api/ui-styles#by-component) ·
`AsDate` ([Vue](/api/vue-form#fields), [React](/api/react-form#fields)) ·
[`AsDateInputProps`](/api/react-form-controls#useasdate) (React) ·
[`AsDateProps`](/api/react-form#fields) (React) ·
`AsDatetime` ([Vue](/api/vue-form#fields), [React](/api/react-form#fields)) ·
`AsDecimal` ([Vue](/api/vue-form-controls#useasdualinput), [React](/api/react-form-controls#useasdecimal)) ·
[`AsDecimalInputProps`](/api/vue-form-controls#useasdecimalinput-options) (Vue) ·
[`asDecimalNumberShortcuts`](/api/ui-styles#by-component) ·
[`AsDecimalPartProps`](/api/react-form-controls#useasdecimal) (React) ·
[`asDropdownShortcuts`](/api/ui-styles#by-component) ·
[`AsErrorDismiss`](/api/vue-form#composables-custom-container-renderers) (Vue) ·
`AsExportButton` ([Vue](/api/vue-table#asexportbutton), [React](/api/react-table#asexportbutton)) ·
[`asExportButtonShortcuts`](/api/ui-styles#by-component) ·
`AsExportDialog` ([Vue](/api/vue-table#default-parts), [React](/api/react-table#default-parts)) ·
[`AsExportDialogProps`](/api/react-table#astablecontrols) (React) ·
[`asExportDialogShortcuts`](/api/ui-styles#by-component) ·
[`AsExtractorOptions`](/api/ui-styles#component-class-maps) ·
`AsFacts` ([Vue](/api/vue-table#asfacts), [React](/api/react-table#asfacts)) ·
[`AsFactsProps`](/api/react-table#asfacts) (React) ·
`AsField` ([Vue](/api/vue-form#asfield), [React](/api/react-form#asfield)) ·
[`AsFieldComponent`](/api/react-form#astypecomponents) (React) ·
[`AsFieldComponents`](/api/react-form#astypecomponents) (React) ·
[`AsFieldPosition`](/api/vue-form#composables-custom-container-renderers) (Vue) ·
`AsFieldScope` ([Vue](/api/vue-form#asfieldscope), [React](/api/react-form#asfieldscope)) ·
[`AsFieldScopeProps`](/api/vue-form#asfieldscope) (Vue) ·
`AsFieldShell` ([Vue](/api/vue-form#asfieldshell), [React](/api/react-form#asfieldshell)) ·
[`AsFieldShellState`](/api/react-form#asfieldshell) (React) ·
[`asFieldShortcuts`](/api/ui-styles#by-component) ·
[`AsFieldsSelectorProps`](/api/react-table#astablecontrols) (React) ·
`AsFilterDialog` ([Vue](/api/vue-table#default-parts), [React](/api/react-table#default-parts)) ·
[`asFilterDialogShortcuts`](/api/ui-styles#by-component) ·
`AsFilterField` ([Vue](/api/vue-table#default-parts), [React](/api/react-table-state#useastablegrid)) ·
[`AsFilterFieldProps`](/api/react-table#astablecontrols) (React) ·
[`asFilterFieldShortcuts`](/api/ui-styles#by-component) ·
`AsFilterInput` ([Vue](/api/vue-table#default-parts), [React](/api/react-table#default-parts)) ·
[`AsFilterInputProps`](/api/react-table#astablecontrols) (React) ·
`AsFilters` ([Vue](/api/vue-table#asfilters), [React](/api/react-table#asfilters)) ·
[`AsFiltersFoldState`](/api/react-table#asfilters) (React) ·
[`AsFiltersOverflowState`](/api/react-table#asfilters) (React) ·
[`asFiltersShortcuts`](/api/ui-styles#by-component) ·
[`AsFiltersTriggerState`](/api/react-table#asfilters) (React) ·
[`AsFilterValueHelpProps`](/api/react-table#astablecontrols) (React) ·
`AsForm` ([Vue](/api/vue-form#asform), [React](/api/react-form#asform)) ·
[`AsFormDefOf`](/api/react-form#useasformdef) (React) ·
[`AsFormExposed`](/api/vue-form#asformexposed) (Vue) ·
[`asFormGridShortcuts`](/api/ui-styles#by-component) ·
[`AsFormHandle`](/api/react-form#asformhandle) (React) ·
[`AsFormPatchHandle`](/api/vue-form#useasformpatch) (Vue) ·
[`AsFormProps`](/api/react-form) (React) ·
[`AsFormRenderState`](/api/react-form#asform) (React) ·
[`AsFormRoot`](/api/react-form#asformroot) (React) ·
[`asFormShortcuts`](/api/ui-styles#by-component) ·
[`AsFormState`](/api/react-form#useasformstate-select-form) (React) ·
[`asFpillShortcuts`](/api/ui-styles#by-component) ·
[`AsGrid`](/api/react-table-state#useastablegrid) (React) ·
[`AsGridOptions`](/api/react-table-state#useastablegrid) (React) ·
[`AsGroupingConfigProps`](/api/react-table#astablecontrols) (React) ·
[`AsGroupingList`](/api/react-table-state#useasgroupingbar) (React) ·
[`asGroupingShortcuts`](/api/ui-styles#by-component) ·
[`AsGroupingSort`](/api/react-table-state#useasgroupingbar) (React) ·
`AsGroupRowsDialog` ([Vue](/api/vue-table#default-parts), [React](/api/react-table#default-parts)) ·
[`AsGroupRowsDialogProps`](/api/react-table#astablecontrols) (React) ·
[`AsGroupRowsState`](/api/react-table#asanalyticaltable) (React) ·
[`AsGroupState`](/api/react-table#asanalyticaltable) (React) ·
[`AsGroupTotalState`](/api/react-table#asanalyticaltable) (React) ·
`AsGroupUseProps` ([Vue](/api/vue-form-controls#useasgroupuse), [React](/api/react-form-controls#helpers-for-controls)) ·
[`AsHeaderCellView`](/api/react-table-state#asrowview) (React) ·
[`AsHeaders`](/api/react-table#definecells) (React) ·
`AsInput` ([Vue](/api/vue-form#fields), [React](/api/react-form-controls#useastextinput)) ·
`AsIterator` ([Vue](/api/vue-form#asiterator), [React](/api/react-form#asiterator)) ·
`AsKpis` ([Vue](/api/vue-table#askpis), [React](/api/react-table#askpis)) ·
[`AsKpisProps`](/api/react-table#askpis) (React) ·
[`asKpisShortcuts`](/api/ui-styles#by-component) ·
[`AsLevelList`](/api/react-table-state#useasgroupingbar) (React) ·
[`AsLocaleProvider`](/api/react-form#aslocaleprovider) (React) ·
[`AsMeasuredProps`](/api/react-table-state) (React) ·
`AsMultiSelect` ([Vue](/api/vue-form#fields), [React](/api/react-form#asmultiselect)) ·
[`asMultiSelectShortcuts`](/api/ui-styles#by-component) ·
[`asNameBubbleShortcuts`](/api/ui-styles#by-component) ·
`AsNestedSectionsStore` ([Vue](/api/vue-form#useasnestedsections), [React](/api/react-form#useasnestedsections)) ·
[`asNoDataShortcuts`](/api/ui-styles#by-component) ·
`AsNumber` ([Vue](/api/vue-form#fields), [React](/api/react-form#fields)) ·
[`AsNumberInputProps`](/api/react-form-controls#useasnumberinput) (React) ·
`AsObject` ([Vue](/api/vue-form#fields), [React](/api/react-form#fields)) ·
[`asObjectShortcuts`](/api/ui-styles#by-component) ·
[`asOfflineNoteShortcuts`](/api/ui-styles#by-component) ·
[`asOrderableListShortcuts`](/api/ui-styles#by-component) ·
[`asPageShortcuts`](/api/ui-styles#by-component) ·
`AsParagraph` ([Vue](/api/vue-form#fields), [React](/api/react-form#fields)) ·
`AsPasskey` ([Vue](/api/vue-aooth#component-aspasskey), [React](/api/react-aooth#aspasskey)) ·
`AsPasskeyRequest` ([Vue](/api/vue-aooth#component-aspasskey), [React](/api/react-aooth#aspasskey)) ·
[`asPasskeyShortcuts`](/api/ui-styles#by-component) ·
`AsPasswordPolicyResult` ([Vue](/api/vue-aooth#evaluatepasswordpolicies), [React](/api/react-aooth#evaluatepasswordpolicies)) ·
`AsPasswordRules` ([Vue](/api/vue-aooth#component-aspasswordrules), [React](/api/react-aooth#aspasswordrules)) ·
`AsPasswordRulesPolicy` ([Vue](/api/vue-aooth#component-aspasswordrules), [React](/api/react-aooth#aspasswordrules)) ·
[`asPasswordRulesShortcuts`](/api/ui-styles#by-component) ·
[`AspectGate`](/api/ui-table-url#gateowns) ·
[`AspectMask`](/api/ui-table-presets#presetsnapshot) ·
[`AsPickerOptionProps`](/api/react-form-controls#useaspicker) (React) ·
[`AsPickerPopup`](/api/react-form#aspickerpopup) (React) ·
`AsPresetConfig` ([Vue](/api/vue-table#preset-option), [React](/api/react-table#aspresetconfig)) ·
`AsPresetDialog` ([Vue](/api/vue-table#default-parts), [React](/api/react-table#default-parts)) ·
[`asPresetDialogShortcuts`](/api/ui-styles#by-component) ·
[`AsPresetEntry`](/api/moost-ui-presets#aspresetentry) ·
[`AsPresetEntryData`](/api/ui-table-presets#presets-application-types) ·
[`AsPresetEntryRow`](/api/ui-table-presets#presets-application-types) ·
[`AsPresetOptions`](/api/react-table-state) (React) ·
`AsPresetPicker` ([Vue](/api/vue-table#aspresetpicker), [React](/api/react-table#aspresetpicker)) ·
[`asPresetPickerShortcuts`](/api/ui-styles#by-component) ·
[`AsPresetsAppProvider`](/api/react-table#aspresetsappprovider) (React) ·
[`AsPresetSaveAs`](/api/react-table-state) (React) ·
[`AsPresetsController`](/api/moost-ui-presets#aspresetscontroller) ·
[`AsPresetsErrorCode`](/api/moost-ui-presets#routes) ·
[`asPresetVunor`](/api/ui-styles#aspresetvunor) ·
[`AsPresetVunorOptions`](/api/ui-styles) ·
`AsQrCode` ([Vue](/api/vue-aooth#component-asqrcode), [React](/api/react-aooth#asqrcode)) ·
[`asQrCodeShortcuts`](/api/ui-styles#by-component) ·
`AsQuickView` ([Vue](/api/vue-table#asquickview), [React](/api/react-table#asquickview)) ·
[`AsQuickViewProps`](/api/react-table#asquickview) (React) ·
[`asQuickViewShortcuts`](/api/ui-styles#by-component) ·
`AsRadio` ([Vue](/api/vue-form#fields), [React](/api/react-form#fields)) ·
`AsRef` ([Vue](/api/vue-form#asref-slots), [React](/api/react-form#asref)) ·
`AsRefPicker` ([Vue](/api/vue-table#asrefpicker), [React](/api/react-table#asrefpicker)) ·
[`AsRefPickerRow`](/api/react-form-controls#useasrefpicker) (React) ·
[`asRefPickerShortcuts`](/api/ui-styles#by-component) ·
[`AsRefRenderState`](/api/react-form#asref) (React) ·
[`asRefShortcuts`](/api/ui-styles#by-component) ·
`AsResidualFilter` ([Vue](/api/vue-table#default-parts), [React](/api/react-table#default-parts)) ·
[`AsResidualFilterProps`](/api/react-table#astablecontrols) (React) ·
[`asResidualFilterShortcuts`](/api/ui-styles#by-component) ·
[`AsResolver`](/api/ui-styles#asresolver) ·
[`AsRow`](/api/react-table#astable) (React) ·
`AsRowActions` ([Vue](/api/vue-table#default-parts), [React](/api/react-table-state#useasrowactions)) ·
[`AsRowActionsProps`](/api/react-table#astablecontrols) (React) ·
[`asRowActionsShortcuts`](/api/ui-styles#by-component) ·
[`AsRowAttributes`](/api/react-table-state) (React) ·
[`AsRowsPage`](/api/react-table-state#functions) (React) ·
[`AsRowView`](/api/react-table-state#asrowview) (React) ·
`AsSelect` ([Vue](/api/vue-form#fields), [React](/api/react-form#fields)) ·
[`AsSelectCellState`](/api/react-table#astable) (React) ·
[`AsSelectHeaderState`](/api/react-table#astable) (React) ·
[`asSelectionBannerShortcuts`](/api/ui-styles#by-component) ·
`AsServedTexts` ([Vue](/api/vue-form#getasservedtexts), [React](/api/react-form#aslocaleprovider)) ·
[`AsSorterEntry`](/api/react-table-state) (React) ·
[`AsSortersConfigProps`](/api/react-table#astablecontrols) (React) ·
[`asSorterShortcuts`](/api/ui-styles#by-component) ·
`AsSsoProvider` ([Vue](/api/vue-aooth#component-asssoproviders), [React](/api/react-aooth#asssoproviders)) ·
`AsSsoProviders` ([Vue](/api/vue-aooth#component-asssoproviders), [React](/api/react-aooth#asssoproviders)) ·
[`asSsoProvidersShortcuts`](/api/ui-styles#by-component) ·
`AsStatusBadge` ([Vue](/api/vue-table#asstatusbadge), [React](/api/react-table#asstatusbadge)) ·
[`AsStatusBadgeProps`](/api/react-table#asstatusbadge) (React) ·
[`asStatusShortcuts`](/api/ui-styles#by-component) ·
[`asStepperShortcuts`](/api/ui-styles#by-component) ·
`AsTable` ([Vue](/api/vue-table#astable), [React](/api/react-table#astable)) ·
`AsTableActions` ([Vue](/api/vue-table#astableactions), [React](/api/react-table#astableactions)) ·
[`AsTableActionsHandle`](/api/react-table-state#usetableactions) (React) ·
[`asTableActionsShortcuts`](/api/ui-styles#by-component) ·
[`AsTableActionsState`](/api/react-table-state#state-table) (React) ·
`AsTableCellValue` ([Vue](/api/vue-table#createdefaultcelltypes), [React](/api/react-table#createdefaultcelltypes)) ·
[`AsTableControls`](/api/react-table#astablecontrols) (React) ·
[`AsTableEmptyState`](/api/react-table#astable) (React) ·
`AsTableErrorKind` ([Vue](/api/vue-table#astableroot), [React](/api/react-table#astableroot)) ·
[`AsTableErrorState`](/api/react-table#astable) (React) ·
[`AsTableEvent`](/api/react-table#astableroot) (React) ·
[`AsTableHandle`](/api/react-table-state#astablehandle) (React) ·
`AsTableHeaderCell` ([Vue](/api/vue-table#default-parts), [React](/api/react-table#default-parts)) ·
[`AsTableHeaderCellProps`](/api/react-table#astablecontrols) (React) ·
[`AsTableMaps`](/api/react-table#astableroot) (React) ·
[`AsTableModelProps`](/api/react-table#astableroot) (React) ·
[`AsTableModels`](/api/react-table-state#state-table) (React) ·
[`AsTablePresetHandle`](/api/react-table-state#presetsurface) (React) ·
[`AsTablePresetState`](/api/react-table-state#presetsurface) (React) ·
[`AsTableProps`](/api/react-table) (React) ·
[`AsTableRenderProps`](/api/react-table#aswindowtable) (React) ·
`AsTableRoot` ([Vue](/api/vue-table#astableroot), [React](/api/react-table#astableroot)) ·
[`asTableShortcuts`](/api/ui-styles#by-component) ·
[`AsTableState`](/api/react-table-state#state-table) (React) ·
[`AsTableUrlQueryAdapter`](/api/react-table-state#usetableurlquery) (React) ·
[`AsTextInputProps`](/api/react-form-controls#useastextinput) (React) ·
`AsTime` ([Vue](/api/vue-form#fields), [React](/api/react-form#fields)) ·
[`AsTotalList`](/api/react-table-state#useasgroupingbar) (React) ·
`AsTuple` ([Vue](/api/vue-form#fields), [React](/api/react-form#fields)) ·
[`AsTuplePosition`](/api/react-form#useastuple) (React) ·
[`AsTypeComponents`](/api/react-form#astypecomponents) (React) ·
[`AsUiMessageCode`](/api/ui-values#as-ui-messages) ·
`AsUnion` ([Vue](/api/vue-form#fields), [React](/api/react-form#fields)) ·
[`AsUnionVariant`](/api/react-form#useasunion) (React) ·
`AsValueHelpDialog` ([Vue](/api/vue-table#asvaluehelpdialog), [React](/api/react-table#asvaluehelpdialog)) ·
[`asValueHelpDialogShortcuts`](/api/ui-styles#by-component) ·
[`AsVunorPresetOptions`](/api/ui-styles) ·
[`AsWfErrorState`](/api/react-wf#aswfform) (React) ·
`AsWfFinish` ([Vue](/api/vue-wf#aswffinish), [React](/api/react-wf#aswffinish)) ·
[`asWfFinishActionsShortcuts`](/api/ui-styles#by-component) ·
[`asWfFinishCountdownShortcuts`](/api/ui-styles#by-component) ·
[`asWfFinishMessageShortcuts`](/api/ui-styles#by-component) ·
[`asWfFinishOptionShortcuts`](/api/ui-styles#by-component) ·
[`asWfFinishPrimaryShortcuts`](/api/ui-styles#by-component) ·
[`AsWfFinishProps`](/api/react-wf#aswffinish) (React) ·
[`asWfFinishShortcuts`](/api/ui-styles#by-component) ·
[`asWfFinishSkipShortcuts`](/api/ui-styles#by-component) ·
`AsWfForm` ([Vue](/api/vue-wf#component-aswfform), [React](/api/react-wf#aswfform)) ·
[`AsWfFormHandle`](/api/react-wf#aswfformhandle) (React) ·
[`asWfFormLoadingShortcuts`](/api/ui-styles#by-component) ·
[`AsWfFormOptionsProps`](/api/react-wf#aswfform) (React) ·
[`AsWfFormProps`](/api/react-wf#aswfform) (React) ·
[`AsWfFormRenderState`](/api/react-wf#aswfroot) (React) ·
[`asWfFormShortcuts`](/api/ui-styles#by-component) ·
[`AsWfFormSource`](/api/react-wf#aswfroot) (React) ·
[`AsWfFormState`](/api/react-wf#aswfformstate) (React) ·
[`AsWfRoot`](/api/react-wf#aswfroot) (React) ·
[`AsWfRootProps`](/api/react-wf#aswfroot) (React) ·
[`AsWfStateRecord`](/api/moost-wf#aswfstaterecord) ·
[`AsWfStore`](/api/moost-wf#aswfstore) ·
[`AsWfStoreOptions`](/api/moost-wf#aswfstore) ·
[`AsWindowGrid`](/api/react-table-state#useaswindowtablegrid) (React) ·
[`asWindowScrollbarShortcuts`](/api/ui-styles#by-component) ·
[`asWindowSkeletonShortcuts`](/api/ui-styles#by-component) ·
`AsWindowTable` ([Vue](/api/vue-table#aswindowtable), [React](/api/react-table#aswindowtable)) ·
[`asWindowTableShortcuts`](/api/ui-styles#by-component)

### B

[`bakedIcons`](/api/ui-styles#bakedicons) ·
`browserPresets` ([Vue](/api/vue-table-state#browserpresets), [React](/api/react-table-state#browserpresets)) ·
`BrowserPresetsOptions` ([Vue](/api/vue-table-state#browserpresets), [React](/api/react-table-state#browserpresets)) ·
[`buildDescendantErrorCounts`](/api/ui-forms#errors) ·
[`buildFormDiff`](/api/ui-forms#buildformdiff) ·
[`buildFormRebase`](/api/ui-forms#buildformrebase) ·
[`buildGridClasses`](/api/ui#grid-layout) ·
[`buildModelRoutes`](/api/ui-tables#buildmodelroutes) ·
[`BuildQueryOptions`](/api/vue-table-state#functions) (Vue) ·
[`buildTableQuery`](/api/ui-table#buildtablequery) ·
[`BuildTableQueryOptions`](/api/ui-table)

### C

[`canonicalPresetSnapshot`](/api/ui-table-presets#presets-dirty-detection) ·
[`CellBindings`](/api/vue-table-state#cell-bindings) (Vue) ·
[`cellDate`](/api/ui-table#cell-text) ·
[`CellLocale`](/api/vue-table#providecelllocale) (Vue) ·
`CellStatusMap` ([Vue](/api/vue-table#cellstatusmap), [React](/api/react-table#cellstatusmap)) ·
[`CellTextOptions`](/api/ui-table#celltextoptions) ·
`ChartByChoice` ([Vue](/api/vue-table-state#usetablechart), [React](/api/react-table-state#usetablechart)) ·
`ChartChoice` ([Vue](/api/vue-table-state#usetablechart), [React](/api/react-table-state#usetablechart)) ·
[`chartLine`](/api/ui-table#chartline) ·
[`ChartLine`](/api/ui-table#chartline) ·
`ChartName` ([Vue](/api/vue-table-state#useaschartshown), [React](/api/react-table-state#useaschartshown)) ·
`chartNames` ([Vue](/api/vue-table-state#useaschartshown), [React](/api/react-table-state#useaschartshown)) ·
[`ChartNode`](/api/ui-table#chartline) ·
[`ChartPick`](/api/ui-table#tablecharts) ·
`ChartPoint` ([Vue](/api/vue-table-state#usetablechart), [React](/api/react-table-state#usetablechart)) ·
`ChartRef` ([Vue](/api/vue-table-state#usetablechart), [React](/api/react-table-state#usetablechart)) ·
[`chartScale`](/api/ui-table#chartscale) ·
[`ChartScale`](/api/ui-table#chartscale) ·
[`ChartScaleOptions`](/api/ui-table#chartscale) ·
[`ChartShapePoint`](/api/ui-table#chartline) ·
[`ChartShown`](/api/vue-table-state#useaschartshown) (Vue) ·
[`ChartSlice`](/api/ui-table#chartline) ·
[`chartSlices`](/api/ui-table#chartline) ·
`ChartTick` ([Vue](/api/vue-table-state#usetablechart), [React](/api/react-table-state#usetablechart)) ·
`ChartTotalChoice` ([Vue](/api/vue-table-state#usetablechart), [React](/api/react-table-state#usetablechart)) ·
[`chartTrend`](/api/ui-table#chartline) ·
`ChartTrend` ([Vue](/api/vue-table-state#usetablechart), [React](/api/react-table-state#usetablechart)) ·
[`ChartTrendLine`](/api/ui-table#chartline) ·
`ChartType` ([Vue](/api/vue-table-state#usetablechart), [React](/api/react-table-state#usetablechart)) ·
`ChartWhole` ([Vue](/api/vue-table-state#usetablechart), [React](/api/react-table-state#usetablechart)) ·
[`classOf`](/api/react-form) (React) ·
[`clearKeepingFocus`](/api/react-form-controls#focus) (React) ·
[`clearTableCache`](/api/vue-table-state) (Vue) ·
[`ClientFactory`](/api/ui-clients#clientfactory) ·
[`ClientFactoryOptions`](/api/ui-clients#clientfactory) ·
[`ClientLike`](/api/ui-clients#clientfactory) ·
[`CloneUnwrap`](/api/ui-forms#deepclone) ·
[`codeOf`](/api/ui-values#arrangetext) ·
[`coerceNumericText`](/api/ui-values#exact-numbers) ·
[`collectExportRows`](/api/ui-table#collectexportrows) ·
[`CollectExportRowsOptions`](/api/ui-table#collectexportrows) ·
[`ColumnDef`](/api/ui-tables#columndef) ·
[`columnDefaultCondition`](/api/ui-table#conditions-per-type) ·
[`columnFilterConditions`](/api/ui-table#conditions-per-type) ·
[`columnFilterKind`](/api/ui-table#conditions-per-type) ·
[`columnFilterType`](/api/ui-table#conditions-per-type) ·
[`ColumnFilterType`](/api/ui-table#conditions-per-type) ·
`ColumnMenuConfig` ([Vue](/api/vue-table#columnmenuconfig), [React](/api/react-table#columnmenuconfig)) ·
[`ColumnReorderPosition`](/api/ui-table#column-widths) ·
[`ColumnValueKind`](/api/ui-tables#columnvaluekind) ·
[`ColumnWidthEntry`](/api/ui-table#column-widths) ·
[`ColumnWidthsMap`](/api/ui-table#column-widths) ·
[`commonShortcuts`](/api/ui-styles#shortcuts) ·
[`compactFieldFilters`](/api/ui-table#condition-helpers) ·
[`compareExact`](/api/ui-values#exact-numbers) ·
[`compileFieldFn`](/api/ui-fns#compilefieldfn) ·
[`compileTableFn`](/api/ui-fns#compilefieldfn) ·
[`compileTopFn`](/api/ui-fns#compilefieldfn) ·
[`compileValidatorFn`](/api/ui-fns#compilefieldfn) ·
[`componentClasses`](/api/ui-styles#component-class-maps) ·
[`componentCompanions`](/api/ui-styles#component-class-maps) ·
[`componentPackages`](/api/ui-styles#component-class-maps) ·
[`computeDefaultColumnWidth`](/api/ui-table#column-widths) ·
[`ConditionEncoder`](/api/ui-table#createcolumnvalueencoder) ·
[`conditionLabel`](/api/ui-table#condition-helpers) ·
[`conditionsForType`](/api/ui-table#conditions-per-type) ·
[`CONFIG_TABS`](/api/react-table-state#dialog-hooks) (React) ·
[`ConfigSummary`](/api/react-table-state) (React) ·
`ConfigTab` ([Vue](/api/vue-table-state), [React](/api/react-table-state)) ·
[`ConfirmOptions`](/api/react-table-state#functions) (React) ·
[`ConfirmRequest`](/api/react-table-state) (React) ·
[`ConfirmScope`](/api/vue-table-state#functions) (Vue) ·
`consentRule` ([Vue](/api/vue-aooth#consentrule), [React](/api/react-aooth#consentrule)) ·
[`ConsentSegment`](/api/react-aooth#useasconsentarray) (React) ·
[`createAsBaseUnoConfig`](/api/ui-styles#createasbaseunoconfig) ·
[`createAsExtractor`](/api/ui-styles#component-class-maps) ·
`createAsFormDef` ([Vue](/api/vue-form#createasformdef), [React](/api/react-form#createasformdef)) ·
[`createAsHttpOutlet`](/api/moost-wf#createashttpoutlet) ·
[`createAsNestedSectionsStore`](/api/react-form#useasnestedsections) (React) ·
[`createColumnValueEncoder`](/api/ui-table#createcolumnvalueencoder) ·
`createDefaultCellTypes` ([Vue](/api/vue-table#createdefaultcelltypes), [React](/api/react-table#createdefaultcelltypes)) ·
[`createDefaultControls`](/api/vue-table#createdefaultcontrols) (Vue) ·
`createDefaultTypes` ([Vue](/api/vue-form#createdefaulttypes), [React](/api/react-form#createdefaulttypes)) ·
[`createDistinctPager`](/api/ui-value-help#createdistinctpager) ·
[`createFieldValidator`](/api/ui-forms#createfieldvalidator) ·
[`createFormData`](/api/ui-forms#createformdata) ·
[`createFormDef`](/api/ui-forms#createformdef) ·
[`CreateFormDefOptions`](/api/ui-forms) ·
[`createFormValueResolver`](/api/ui-forms#createformvalueresolver) ·
[`createIconsLoader`](/api/ui-styles#createiconsloader) ·
[`createStaticTableState`](/api/vue-table-state#usetable) (Vue) ·
[`createTableDef`](/api/ui-tables#createtabledef) ·
[`createXlsx`](/api/ui-table#createxlsx) ·
[`csvCell`](/api/ui-table#tocsv) ·
[`CsvOptions`](/api/ui-table) ·
[`currencyDigits`](/api/ui-values#tomainunit) ·
[`CurrencyDisplay`](/api/ui-values#decimal-parts) ·
[`cx`](/api/react-form) (React)

### D

[`DateShortcut`](/api/ui-table#date-and-time-filters) ·
[`dateShortcuts`](/api/ui-table#date-and-time-filters) ·
[`DateValue`](/api/ui-values#todate) ·
[`DB_AMOUNT_CURRENCY`](/api/ui#annotation-key-constants) ·
[`DB_AMOUNT_CURRENCY_REF`](/api/ui#annotation-key-constants) ·
[`DB_COLUMN_PRECISION`](/api/ui#annotation-key-constants) ·
[`DB_HTTP_PATH`](/api/ui#annotation-key-constants) ·
[`DB_REL_FK`](/api/ui#annotation-key-constants) ·
[`DB_UNIT`](/api/ui#annotation-key-constants) ·
[`DB_UNIT_REF`](/api/ui#annotation-key-constants) ·
[`DB_WRITE_ONLY`](/api/ui#annotation-key-constants) ·
[`debounce`](/api/ui-table#utilities) ·
[`DecimalParts`](/api/ui-values#decimal-parts) ·
[`DecomposedUniqueryFilter`](/api/ui-table#decomposeuniqueryfilter) ·
[`decomposeUniqueryFilter`](/api/ui-table#decomposeuniqueryfilter) ·
[`DecomposeUniqueryFilterOptions`](/api/ui-table) ·
[`deepClone`](/api/ui-forms#deepclone) ·
[`deepEqual`](/api/ui-forms#deepequal) ·
[`DEFAULT_BOOLEAN_LABELS`](/api/ui-forms#extractliteraloptions) ·
[`DEFAULT_COL_SPAN`](/api/ui#grid-layout) ·
[`DEFAULT_ROW_SPAN`](/api/ui#grid-layout) ·
[`defaultAsIconAliases`](/api/ui-styles) ·
[`defaultAsVunorOptions`](/api/ui-styles#defaultasvunoroptions) ·
[`defaultCondition`](/api/ui-table#conditions-per-type) ·
[`defaultPeriod`](/api/ui-table#resolvegrouping) ·
[`defaultTotals`](/api/ui-table#resolvegrouping) ·
[`defineCells`](/api/react-table#definecells) (React) ·
[`defineShortcuts`](/api/ui-styles#defineshortcuts) ·
[`derivePresetAspects`](/api/ui-table-presets#presetsnapshot) ·
[`deserializeDraft`](/api/ui-table-presets#presets-local-draft) ·
[`deserializeServedType`](/api/ui-values#deserializeservedtype) ·
[`detectUnionVariant`](/api/ui-forms#detectunionvariant) ·
[`DEV`](/api/ui-table#utilities) ·
[`DisplayColumnDef`](/api/ui-table#display-columns) ·
[`displayValue`](/api/ui-values#displayvalue) ·
[`DisplayValueOptions`](/api/ui-values) ·
[`DistinctPager`](/api/ui-value-help#createdistinctpager) ·
[`DistinctPagerOptions`](/api/ui-value-help) ·
`downloadExport` ([Vue](/api/vue-table-state), [React](/api/react-table-state)) ·
[`DRAFT_PERSISTED_ASPECTS`](/api/ui-table-presets#presets-local-draft) ·
[`draftMatchesPreset`](/api/ui-table-presets#presets-local-draft) ·
[`DraftPersistedAspect`](/api/ui-table-presets#presets-local-draft) ·
[`DroppedFields`](/api/ui-table-presets#droppedfields) ·
`DroppedFieldsReport` ([Vue](/api/vue-table#astableroot), [React](/api/react-table#astableroot)) ·
[`DroppedGrouping`](/api/ui-table#resolvegrouping)

### E

[`emptiedValue`](/api/ui-forms#emptiedvalue) ·
[`enforceScale`](/api/ui-values#decimal-parts) ·
`EnterAction` ([Vue](/api/vue-table-state#usetablenavbridge), [React](/api/react-table-state)) ·
[`escapeRegex`](/api/ui-table#parsecolumnfilterinput) ·
`evaluatePasswordPolicies` ([Vue](/api/vue-aooth#evaluatepasswordpolicies), [React](/api/react-aooth#evaluatepasswordpolicies)) ·
`ExcelExport` ([Vue](/api/vue-table-state), [React](/api/react-table-state)) ·
[`EXPECT_ARRAY_UNIQUE_ITEMS`](/api/ui#annotation-key-constants) ·
[`EXPECT_MAX_LENGTH`](/api/ui#annotation-key-constants) ·
`ExportAbortError` ([Vue](/api/vue-table-state), [React](/api/react-table-state), [ui-table](/api/ui-table#collectexportrows)) ·
`ExportButtonOptions` ([Vue](/api/vue-table-state#useasexportbutton), [React](/api/react-table-state#useasexportbutton)) ·
`ExportButtonRun` ([Vue](/api/vue-table-state#useasexportbutton), [React](/api/react-table-state#useasexportbutton)) ·
`ExportCellFormatter` ([Vue](/api/vue-table-state), [React](/api/react-table-state)) ·
`ExportDialogChange` ([Vue](/api/vue-table-state#useasexportdialog), [React](/api/react-table-state#useasexportdialog)) ·
`ExportDialogColumn` ([Vue](/api/vue-table-state#useasexportdialog), [React](/api/react-table-state#useasexportdialog)) ·
`ExportError` ([Vue](/api/vue-table-state), [React](/api/react-table-state)) ·
`ExportErrorCode` ([Vue](/api/vue-table-state), [React](/api/react-table-state)) ·
`ExportOption` ([Vue](/api/vue-table-state#useasexportdialog), [React](/api/react-table-state#useasexportdialog)) ·
[`ExportPage`](/api/ui-table#collectexportrows) ·
[`ExportPageFetcher`](/api/ui-table#collectexportrows) ·
`ExportPreviewCell` ([Vue](/api/vue-table-state#useasexportdialog), [React](/api/react-table-state#useasexportdialog)) ·
`ExportPreviewSheet` ([Vue](/api/vue-table-state#useasexportdialog), [React](/api/react-table-state#useasexportdialog)) ·
`ExportResult` ([Vue](/api/vue-table-state), [React](/api/react-table-state)) ·
`ExportResultBase` ([Vue](/api/vue-table-state), [React](/api/react-table-state)) ·
`ExportRowsOptions` ([Vue](/api/vue-table-state), [React](/api/react-table-state)) ·
[`ExportScalar`](/api/ui-table#tocsv) ·
`ExportSettings` ([Vue](/api/vue-table-state), [React](/api/react-table-state)) ·
`ExportValue` ([Vue](/api/vue-table-state), [React](/api/react-table-state), [ui-table](/api/ui-table#typedsheet)) ·
`ExportValues` ([Vue](/api/vue-table-state), [React](/api/react-table-state), [ui-table](/api/ui-table#typedsheet)) ·
`ExportWay` ([Vue](/api/vue-table-state#useasexportdialog), [React](/api/react-table-state#useasexportdialog)) ·
`extractIdentifier` ([Vue](/api/vue-table-state), [React](/api/react-table-state)) ·
[`extractLiteralOptions`](/api/ui-forms#extractliteraloptions) ·
[`extractMeasurement`](/api/ui-values#extractmeasurement) ·
[`extractPassContext`](/api/moost-wf#extractpasscontext) ·
[`extractValueHelp`](/api/ui-value-help#extractvaluehelp)

### F

[`Fact`](/api/ui-table#recordfacts) ·
[`factFields`](/api/ui-table#recordfacts) ·
`FailedGroupsRow` ([Vue](/api/vue-table-state#usetablegroups), [React](/api/react-table-state#usetablegroups)) ·
[`FieldFilters`](/api/ui-table#fieldfilters) ·
[`FieldMeta`](/api/ui-tables#metaresponse) ·
`fieldOf` ([React](/api/react-form#fieldof), [ui](/api/ui-forms#fieldof)) ·
`FieldPathOf` ([React](/api/react-form#re-exports), [ui](/api/ui-forms#fieldof)) ·
[`fieldsAlongPath`](/api/ui-forms#fieldsalongpath) ·
[`fieldText`](/api/ui-values#usertext) ·
`FieldValueAt` ([React](/api/react-form#re-exports), [ui](/api/ui-forms#fieldof)) ·
[`filledFilterCount`](/api/ui-table#condition-helpers) ·
[`FilterableColumn`](/api/ui-table#conditions-per-type) ·
`FilterChip` ([Vue](/api/vue-table-state#useasfilterfield), [React](/api/react-table-state)) ·
[`FilterCondition`](/api/ui-table#fieldfilters) ·
[`FilterConditionType`](/api/ui-table#fieldfilters) ·
[`FilterDialogChip`](/api/react-table-state) (React) ·
[`FilterDialogTab`](/api/react-table-state) (React) ·
[`filterExprKey`](/api/ui-table#formatfilterexpr) ·
`FilterPasteResult` ([Vue](/api/vue-table-state#useasfilterfield), [React](/api/react-table-state)) ·
[`filtersToUniqueryFilter`](/api/ui-table#filterstouniqueryfilter) ·
[`FiltersToUniqueryOptions`](/api/ui-table) ·
[`FilterSummary`](/api/vue-table-state#usefiltersummary) (Vue) ·
`FilterSummaryItem` ([Vue](/api/vue-table-state#usefiltersummary), [React](/api/react-table-state#usefiltersummary)) ·
[`filterTokenLabel`](/api/ui-table#condition-helpers) ·
[`finishWf`](/api/moost-wf#finishwf) ·
[`FinishWfOpts`](/api/moost-wf#finishwf) ·
`FnChoice` ([Vue](/api/vue-table-state#useasgroupingbar), [React](/api/react-table-state#useasgroupingbar)) ·
[`focusFirstAfter`](/api/vue-form-controls#useasfocusfirstafter) (Vue) ·
`focusFirstField` ([Vue](/api/vue-form-controls#focus), [React](/api/react-form-controls#focus)) ·
`focusNewFocusableAfter` ([Vue](/api/vue-form-controls#useasfocusfirstafter), [React](/api/react-form-controls#focus)) ·
[`focusQuietly`](/api/react-form-controls#focus) (React) ·
[`FORM_ERROR_KEY`](/api/ui-forms#errors) ·
[`FormActionInfo`](/api/ui-forms#getdeclaredformactions) ·
[`FormArrayFieldDef`](/api/ui-forms#formfielddef) ·
[`formatCellItems`](/api/ui-table#cell-text) ·
[`formatCellText`](/api/ui-table#cell-text) ·
[`formatDecimalForDisplay`](/api/ui-values#formatdecimalfordisplay) ·
[`FormatDecimalOptions`](/api/ui-values) ·
[`formatFieldValue`](/api/ui-table#formatfieldvalue) ·
[`formatFilterCondition`](/api/ui-table#parsecolumnfilterinput) ·
[`formatFilterExpr`](/api/ui-table#formatfilterexpr) ·
[`formatIndexedLabelParts`](/api/ui-forms#formatindexedlabelparts) ·
[`formatLocaleOf`](/api/ui-values#formatlocaleof) ·
[`FormDef`](/api/ui-forms#formdef) ·
[`FormDiffOptions`](/api/ui-forms) ·
[`FormDiffResult`](/api/ui-forms#buildformdiff) ·
[`FormFieldChange`](/api/ui-forms#buildformdiff) ·
[`FormFieldDef`](/api/ui-forms#formfielddef) ·
[`FormObjectFieldDef`](/api/ui-forms#formfielddef) ·
[`formPayload`](/api/ui-forms#formpayload) ·
[`FormRebaseOptions`](/api/ui-forms) ·
[`FormRebaseResult`](/api/ui-forms#buildformrebase) ·
[`formShortcuts`](/api/ui-styles#shortcuts) ·
[`FormTupleFieldDef`](/api/ui-forms#formfielddef) ·
[`FormUnionFieldDef`](/api/ui-forms#formfielddef) ·
[`FormUnionVariant`](/api/ui-forms#formunionvariant) ·
[`FormValidator`](/api/ui-forms#getformvalidator) ·
[`fromWireSnapshot`](/api/ui-table-presets#towiresnapshot)

### G

[`gateOwns`](/api/ui-table-url#gateowns) ·
`getAsServedTexts` ([Vue](/api/vue-form#getasservedtexts), [React](/api/react-form#aslocaleprovider)) ·
[`getByPath`](/api/ui#getbypath) ·
`getCellValue` ([Vue](/api/vue-table-state), [React](/api/react-table-state), [ui-table](/api/ui-table#cell-text)) ·
[`getColumn`](/api/ui-tables#getcolumn) ·
`getColumnWidth` ([Vue](/api/vue-table-state), [React](/api/react-table-state)) ·
[`getComponentClasses`](/api/ui-styles#component-class-maps) ·
[`getCurrencyDecimals`](/api/ui-values#decimal-parts) ·
[`getCurrencyDisplayParts`](/api/ui-values#decimal-parts) ·
[`getDecimalSeparator`](/api/ui-values#decimal-parts) ·
[`getDeclaredFormAction`](/api/ui-forms#getdeclaredformactions) ·
[`getDeclaredFormActions`](/api/ui-forms#getdeclaredformactions) ·
`getDefaultClientFactory` ([Vue](/api/vue-table#setdefaultclientfactory), [ui](/api/ui-clients#getdefaultclientfactory)) ·
[`getDefaultOptionalMode`](/api/ui-forms#setdefaultoptionalmode) ·
[`getDefaultValidatorPlugins`](/api/ui-forms#setdefaultvalidatorplugins) ·
[`getFieldMeta`](/api/ui#getfieldmeta) ·
[`getFilterableColumns`](/api/ui-tables#getcolumn) ·
[`getFormActions`](/api/moost-wf#getformactions) ·
[`getFormValidator`](/api/ui-forms#getformvalidator) ·
[`getHelperClasses`](/api/ui-styles#component-class-maps) ·
[`getMetaCacheIdentity`](/api/ui-clients#setmetacacheidentity) ·
[`getMetaEntry`](/api/ui-clients#getmetaentry) ·
[`getMetaTableDef`](/api/ui-clients#getmetatabledef) ·
[`getSortableColumns`](/api/ui-tables#getcolumn) ·
[`getThousandsSeparator`](/api/ui-values#decimal-parts) ·
[`goToTab`](/api/react-table-state#dialog-hooks) (React) ·
[`GridSpanArgs`](/api/ui#grid-layout) ·
[`GridSpec`](/api/ui#grid-layout) ·
[`groupFilter`](/api/ui-table#groupfilter) ·
[`groupingDimensions`](/api/ui-table#resolvegrouping) ·
[`GroupingField`](/api/ui-table#tablegrouping) ·
[`GroupingList`](/api/vue-table-state#useasgroupingbar) (Vue) ·
`GroupingListRow` ([Vue](/api/vue-table-state#useasgroupingbar), [React](/api/react-table-state#useasgroupingbar)) ·
[`groupingMeasures`](/api/ui-table#resolvegrouping) ·
[`GroupingRowProps`](/api/vue-table-state#useasgroupingbar) (Vue) ·
[`GroupingSort`](/api/ui-table#tablegrouping) ·
[`GroupingSortPart`](/api/vue-table-state#useasgroupingbar) (Vue) ·
[`GroupingSource`](/api/ui-table#resolvegrouping) ·
[`GroupingTotal`](/api/ui-table#tablegrouping) ·
[`GroupingUrl`](/api/ui-table-url#readgroupingurl) ·
[`GroupingUrlReader`](/api/ui-table-url#readgroupingurl) ·
[`groupInteger`](/api/ui-values#decimal-parts) ·
[`groupKey`](/api/ui-table#groupfilter) ·
`GroupLink` ([Vue](/api/vue-table-state#usetablegroups), [React](/api/react-table-state#usetablegroups)) ·
[`groupOptions`](/api/ui-forms#groupoptions) ·
`GroupRow` ([Vue](/api/vue-table-state#usetablegroups), [React](/api/react-table-state#usetablegroups)) ·
`GroupRowsPage` ([Vue](/api/vue-table-state#usetablegroups), [React](/api/react-table-state#usetablegroups)) ·
`GroupRowsSetting` ([Vue](/api/vue-table#asanalyticaltable), [React](/api/react-table#asanalyticaltable)) ·
`GroupRowsTarget` ([Vue](/api/vue-table-state#usetablegroups), [React](/api/react-table-state#usetablegroups)) ·
[`GroupStep`](/api/ui-table#groupfilter) ·
[`groupText`](/api/ui-table#groupfilter)

### H

[`handleAsOutletRequest`](/api/moost-wf#handleasoutletrequest-opts-deps) ·
[`hasFieldMeta`](/api/ui#getfieldmeta) ·
[`hasSecondValue`](/api/ui-table#condition-helpers) ·
[`helperAliases`](/api/ui-styles#component-class-maps)

### I

[`IconsLoaderLogger`](/api/ui-styles) ·
[`IconsLoaderOptions`](/api/ui-styles) ·
`identifierFieldsOf` ([Vue](/api/vue-table-state), [React](/api/react-table-state)) ·
[`ignoreHeldEnter`](/api/react-form-controls#focus) (React) ·
[`injectPresetsApp`](/api/vue-table#as-presets-app) (Vue) ·
[`installDynamicResolver`](/api/ui-fns#installdynamicresolver) ·
[`invalidatePresetsCache`](/api/ui-table-presets#presets-session-cache) ·
[`invalidateValueHelpCache`](/api/ui-value-help#invalidatevaluehelpcache) ·
[`InvokeOpts`](/api/vue-table-state#usetableactions) (Vue) ·
[`isArrayField`](/api/ui#type-guards) ·
[`isAuthError`](/api/ui-table-presets#isunavailableerror) ·
[`isColumnFilterable`](/api/ui-table#conditions-per-type) ·
[`isComposing`](/api/react-form-controls#helpers-for-controls) (React) ·
[`isDirtyAgainst`](/api/ui-table-presets#presets-dirty-detection) ·
[`isEmptyDraft`](/api/ui-table-presets#presets-local-draft) ·
[`isFieldDisabled`](/api/ui#isfieldhidden) ·
[`isFieldHidden`](/api/ui#isfieldhidden) ·
[`isFieldReadonly`](/api/ui#isfieldhidden) ·
[`isFieldRequired`](/api/ui-forms#isfieldrequired) ·
[`isFilled`](/api/ui-table#condition-helpers) ·
[`isNumericText`](/api/ui-values#exact-numbers) ·
[`isObjectField`](/api/ui#type-guards) ·
[`isPathDirty`](/api/ui-forms#ispathdirty) ·
[`isPresetsCacheActive`](/api/ui-table-presets#presets-session-cache) ·
[`isPureLiteralUnion`](/api/ui-forms#extractliteraloptions) ·
[`isQuietFocus`](/api/react-form-controls#focus) (React) ·
[`isSimpleEq`](/api/ui-table#condition-helpers) ·
[`isSystemPresetId`](/api/ui-table-presets#presets-id-helpers) ·
[`isTemporalValue`](/api/ui-table#date-and-time-filters) ·
[`isTupleField`](/api/ui#type-guards) ·
[`isUnavailableError`](/api/ui-table-presets#isunavailableerror) ·
[`isUnionField`](/api/ui#type-guards) ·
[`isWfFinished`](/api/moost-wf#iswffinished)

### J

[`joinDecimalString`](/api/ui-values#decimal-parts) ·
[`joinPath`](/api/ui#joinpath)

### K

[`keptPaths`](/api/ui-forms#keptpaths) ·
[`keyInTags`](/api/ui-forms#list-keys) ·
[`KnownFields`](/api/ui-table-presets#hidden-field-pruning) ·
`Kpi` ([Vue](/api/vue-table-state#kpi), [React](/api/react-table-state#kpi)) ·
`KpiChange` ([Vue](/api/vue-table-state#kpi), [React](/api/react-table-state#kpi)) ·
`KpiJudged` ([Vue](/api/vue-table-state#kpitile), [React](/api/react-table-state#kpitile)) ·
`KpiLine` ([Vue](/api/vue-table-state#kpi), [React](/api/react-table-state#kpi)) ·
`KpiLinePoint` ([Vue](/api/vue-table-state#kpi), [React](/api/react-table-state#kpi)) ·
`KpiPeriod` ([Vue](/api/vue-table-state#kpi), [React](/api/react-table-state#kpi)) ·
`kpiPointAt` ([Vue](/api/vue-table-state#kpipointat), [React](/api/react-table-state#kpipointat)) ·
`KpiRef` ([Vue](/api/vue-table-state#kpi), [React](/api/react-table-state#kpi)) ·
`KpiSwitch` ([Vue](/api/vue-table-state#kpi), [React](/api/react-table-state#kpi)) ·
`KpiTargetFor` ([Vue](/api/vue-table-state#kpitile), [React](/api/react-table-state#kpitile)) ·
`KpiTile` ([Vue](/api/vue-table-state#kpitile), [React](/api/react-table-state#kpitile)) ·
`KpiWhyNot` ([Vue](/api/vue-table-state#kpi), [React](/api/react-table-state#kpi))

### L

[`LevelList`](/api/vue-table-state#useasgroupingbar) (Vue) ·
`LevelRow` ([Vue](/api/vue-table-state#useasgroupingbar), [React](/api/react-table-state#useasgroupingbar)) ·
`LinkOfGroup` ([Vue](/api/vue-table-state#usetablegroups), [React](/api/react-table-state#usetablegroups)) ·
[`listsDictionary`](/api/ui-value-help#listsdictionary) ·
[`loadTotals`](/api/ui-table#loadtotals) ·
[`loadValueHelpTexts`](/api/ui-value-help#loadvaluehelptexts) ·
`LocalRowAction` ([Vue](/api/vue-table#rowactionsconfig), [React](/api/react-table#rowactionsconfig))

### M

[`MainActionRequest`](/api/vue-table-state) (Vue) ·
[`markedFacts`](/api/ui-table#recordfacts) ·
[`markServedType`](/api/ui-values#deserializeservedtype) ·
[`matchingOptions`](/api/ui-forms#list-keys) ·
[`MAX_DEFAULT_COLUMN_WIDTH_EM`](/api/ui-table#column-widths) ·
[`Measurement`](/api/ui-values#extractmeasurement) ·
[`MeasurementInfo`](/api/ui-values#extractmeasurement) ·
[`measureRefs`](/api/ui-table#resolvegrouping) ·
[`mergeDisplayColumns`](/api/ui-table#display-columns) ·
[`mergeErrorMaps`](/api/ui-forms#errors) ·
[`mergeFilters`](/api/ui#mergefilters) ·
[`mergeSorters`](/api/ui-table) ·
[`mergeVunorShortcuts`](/api/ui-styles#defineshortcuts) ·
[`META_DEFAULT`](/api/ui#annotation-key-constants) ·
[`META_DESCRIPTION`](/api/ui#annotation-key-constants) ·
[`META_ID`](/api/ui#annotation-key-constants) ·
`META_LABEL` ([React](/api/react-form#re-exports), [ui](/api/ui-values#usertext)) ·
[`META_READONLY`](/api/ui#annotation-key-constants) ·
[`META_REQUIRED`](/api/ui#annotation-key-constants) ·
[`META_SENSITIVE`](/api/ui#annotation-key-constants) ·
[`MetaCacheEntry`](/api/ui-clients#getmetaentry) ·
[`MetaEntryOptions`](/api/ui-clients) ·
[`MetaResponse`](/api/ui-tables#metaresponse) ·
`MoreGroupsRow` ([Vue](/api/vue-table-state#usetablegroups), [React](/api/react-table-state#usetablegroups)) ·
`moveBrowserPresets` ([Vue](/api/vue-table-state#movebrowserpresets), [React](/api/react-table-state#movebrowserpresets)) ·
`MoveBrowserPresetsOptions` ([Vue](/api/vue-table-state#movebrowserpresets), [React](/api/react-table-state#movebrowserpresets)) ·
`MovedPresets` ([Vue](/api/vue-table-state#movebrowserpresets), [React](/api/react-table-state#movebrowserpresets)) ·
[`moveInList`](/api/ui-forms#list-keys)

### N

[`navigateHrefFor`](/api/ui-tables#navigatehreffor) ·
`NavKeyOptions` ([Vue](/api/vue-table-state#usetablenavbridge), [React](/api/react-table-state)) ·
`NetworkStatus` ([Vue](/api/vue-table-state#usenetworkstatus), [React](/api/react-table-state#usenetworkstatus)) ·
[`normaliseSystemPresetId`](/api/ui-table-presets#presets-id-helpers) ·
[`normalizeLoadedEmpty`](/api/ui-forms#normalizeloadedempty) ·
[`NULL_OPS`](/api/ui-table#condition-helpers) ·
[`NUMERIC_VALUE_KINDS`](/api/ui-tables#columnvaluekind)

### O

`OfflineRetry` ([Vue](/api/vue-table-state#usenetworkstatus), [React](/api/react-table-state#usenetworkstatus)) ·
[`omitDerivedFields`](/api/ui-forms#formpayload) ·
[`omitPaths`](/api/ui-forms#errors) ·
[`omitSkippedNavFields`](/api/ui-forms#formpayload) ·
[`onMetaCacheReset`](/api/ui-clients#resetmetacache) ·
[`onValueHelpTexts`](/api/ui-value-help#onvaluehelptexts) ·
`OpenQuickViewOptions` ([Vue](/api/vue-table-state#useasquickview), [React](/api/react-table-state#useasquickview)) ·
[`optDescription`](/api/ui-forms#resolveoptions) ·
[`OptionGroup`](/api/ui-forms#groupoptions) ·
[`optionLabel`](/api/ui-forms#resolveoptions) ·
[`optionValue`](/api/ui-forms#resolveoptions) ·
[`optKey`](/api/ui-forms#resolveoptions) ·
[`optLabel`](/api/ui-forms#resolveoptions) ·
[`OrderableItem`](/api/react-table-state) (React)

### P

[`PaginationControl`](/api/ui-tables#tablequerystate) ·
[`parseColSpan`](/api/ui#grid-layout) ·
[`parseColumnFilterInput`](/api/ui-table#parsecolumnfilterinput) ·
[`parseDecimalInput`](/api/ui-values#parsedecimalinput) ·
[`parseFilterInput`](/api/ui-table#parsecolumnfilterinput) ·
[`parseRowSpan`](/api/ui#grid-layout) ·
[`parseSearch`](/api/ui-table-url#parsesearch-stringifysearch) ·
[`parseStaticOptions`](/api/ui-forms#resolveoptions) ·
`PeriodChoice` ([Vue](/api/vue-table-state#useasgroupingbar), [React](/api/react-table-state#useasgroupingbar)) ·
[`PeriodClock`](/api/ui-table#groupfilter) ·
`PeriodCompare` ([Vue](/api/vue-table-state#tablekpisoptions), [React](/api/react-table-state#tablekpisoptions), [ui-table](/api/ui-table#sparkline)) ·
[`periodSeries`](/api/ui-table#chartscale) ·
[`PeriodUnit`](/api/ui-tables#tabletotalssupport) ·
[`pickedConditions`](/api/ui-table#condition-helpers) ·
[`pickedValues`](/api/ui-table#condition-helpers) ·
[`PRESET_ASPECTS`](/api/ui-table-presets#presetsnapshot) ·
[`PresetAspect`](/api/ui-table-presets#presetsnapshot) ·
[`PresetCapabilities`](/api/ui-table-presets#presets-application-types) ·
[`PresetChartEntry`](/api/ui-table-presets#towiresnapshot) ·
[`PresetColumnWidthEntry`](/api/ui-table-presets#towiresnapshot) ·
[`PresetData`](/api/ui-table-presets#presets-application-types) ·
[`PresetDraft`](/api/ui-table-presets#presets-local-draft) ·
[`PresetEntry`](/api/ui-table-presets#presetstore) ·
[`PresetFilterOpEntry`](/api/ui-table-presets#towiresnapshot) ·
[`PresetGrouping`](/api/ui-table-presets#towiresnapshot) ·
[`PresetLimitReachedBody`](/api/moost-ui-presets#routes) ·
[`PresetManagerRow`](/api/react-table-state) (React) ·
[`PresetManagerSection`](/api/react-table-state) (React) ·
[`PresetPickerItem`](/api/react-table-state) (React) ·
[`PresetPickerSection`](/api/react-table-state) (React) ·
[`PresetRowKind`](/api/react-table-state) (React) ·
[`PresetsClient`](/api/ui-table-presets#presetsclient) ·
[`PresetsClientConfig`](/api/ui-table-presets) ·
[`PresetScope`](/api/ui-table-presets#presetstore) ·
[`PresetsHttpError`](/api/ui-table-presets#isunavailableerror) ·
[`PresetsListResult`](/api/ui-table-presets#presetsclient) ·
[`PresetsLocale`](/api/ui-table-presets) ·
[`PresetSnapshot`](/api/ui-table-presets#presetsnapshot) ·
[`PresetSnapshotWire`](/api/ui-table-presets#towiresnapshot) ·
[`PresetsOptions`](/api/react-table-state) (React) ·
[`PresetSorterEntry`](/api/ui-table-presets#towiresnapshot) ·
[`PresetsSaveAsOptions`](/api/ui-table-presets#presetsclient) ·
[`PresetsSaveResult`](/api/ui-table-presets#presetsclient) ·
[`PresetStore`](/api/ui-table-presets#presetstore) ·
[`pressKeepingFocus`](/api/react-form-controls#focus) (React) ·
[`Props`](/api/vue-form#asform) (Vue) ·
[`provideAsLocale`](/api/vue-form#useaslocale-provideaslocale-getter) (Vue) ·
[`provideAsNestedLevel`](/api/vue-form#provideasnestedlevel-levels) (Vue) ·
[`provideAsNestedSectionsStore`](/api/vue-form#useasnestedsections) (Vue) ·
[`provideAsServedTexts`](/api/vue-form#getasservedtexts) (Vue) ·
[`provideCellLocale`](/api/vue-table#providecelllocale) (Vue) ·
[`prunePresetSnapshot`](/api/ui-table-presets#hidden-field-pruning) ·
[`pruneResidualFilters`](/api/ui-table-presets#hidden-field-pruning)

### Q

`QUERY_TARGET_UNSUPPORTED_REASON` ([Vue](/api/vue-table-state), [React](/api/react-table-state)) ·
[`QueryErrorKind`](/api/vue-table-state) (Vue) ·
`QueryFn` ([Vue](/api/vue-table-state), [React](/api/react-table-state)) ·
`QueryOptions` ([Vue](/api/vue-table-state), [React](/api/react-table-state)) ·
`QuerySelection` ([Vue](/api/vue-table-state#tableselection), [React](/api/react-table-state#tableselection)) ·
`queryTargetGate` ([Vue](/api/vue-table-state), [React](/api/react-table-state)) ·
`QuickViewContent` ([Vue](/api/vue-table#quickviewcontent), [React](/api/react-table#quickviewcontent)) ·
`QuickViewEntry` ([Vue](/api/vue-table#quickviewmap), [React](/api/react-table#quickviewmap)) ·
`QuickViewLink` ([Vue](/api/vue-table#quickviewcontent), [React](/api/react-table#quickviewcontent)) ·
`QuickViewMap` ([Vue](/api/vue-table#quickviewmap), [React](/api/react-table#quickviewmap)) ·
`QuickViewSettings` ([Vue](/api/vue-table#quickviewmap), [React](/api/react-table#quickviewmap))

### R

[`ReactiveTableState`](/api/vue-table-state#reactivetablestate) (Vue) ·
[`readGroupingUrl`](/api/ui-table-url#readgroupingurl) ·
[`readValueHelpTexts`](/api/ui-value-help#readvaluehelptexts) ·
`RebaseOntoResult` ([Vue](/api/vue-form#useasformpatch), [React](/api/react-form#asformhandle)) ·
[`reconcileColumnWidthDefaults`](/api/ui-table#column-widths) ·
[`recordFacts`](/api/ui-table#recordfacts) ·
[`RelationInfo`](/api/ui-tables#metaresponse) ·
`rememberFocus` ([Vue](/api/vue-form-controls#focus), [React](/api/react-form-controls#focus)) ·
`removeRowKeepingFocus` ([Vue](/api/vue-form-controls#removerowkeepingfocus), [React](/api/react-form-controls#focus)) ·
[`reorderColumnNames`](/api/ui-table#column-widths) ·
[`replacementOf`](/api/react-form-controls#focus) (React) ·
[`RESERVED_ID_PREFIXES`](/api/ui-table-presets#presets-id-helpers) ·
`resetDefaultClientFactory` ([Vue](/api/vue-table#setdefaultclientfactory), [React](/api/react-table#setdefaultclientfactory), [ui](/api/ui-clients#getdefaultclientfactory)) ·
[`resetMetaCache`](/api/ui-clients#resetmetacache) ·
[`resolveAspectGate`](/api/ui-table-url#gateowns) ·
[`resolveAttrs`](/api/ui#resolveattrs) ·
[`resolveCellComponent`](/api/vue-table#resolvecellcomponent) (Vue) ·
[`resolveComponent`](/api/ui#resolvecomponent) ·
[`ResolvedRowActions`](/api/vue-table-state#resolverowactions) (Vue) ·
[`ResolvedToolbar`](/api/react-table-state) (React) ·
[`ResolvedValueHelp`](/api/ui-value-help#resolvevaluehelp) ·
[`resolveExportValue`](/api/ui-table#resolveexportvalue) ·
[`resolveFieldProp`](/api/ui#resolvefieldprop) ·
[`resolveFormProp`](/api/ui#resolvefieldprop) ·
[`resolveGridSpec`](/api/ui#grid-layout) ·
[`resolveGrouping`](/api/ui-table#resolvegrouping) ·
[`resolveMeasurement`](/api/ui-values#extractmeasurement) ·
[`resolveOptionalMode`](/api/ui-forms#resolveoptionalmode) ·
[`resolveOptions`](/api/ui-forms#resolveoptions) ·
[`resolveRowActions`](/api/vue-table-state#resolverowactions) (Vue) ·
[`resolveSingularLabel`](/api/ui-forms#resolvesingularlabel) ·
[`resolveSystemPresets`](/api/ui-table-presets#presets-system-presets) ·
[`resolveValueHelp`](/api/ui-value-help#resolvevaluehelp) ·
[`restoreDroppedEntries`](/api/ui-table-presets#hidden-field-pruning) ·
[`retainMetaEntry`](/api/ui-clients#retainmetaentry) ·
`ROW_ACTIONS_PATH` ([Vue](/api/vue-table-state#usetablerenderer), [React](/api/react-table-state)) ·
`ROW_ACTIONS_TYPE` ([Vue](/api/vue-table-state), [React](/api/react-table-state)) ·
[`RowActionsColumnPlacement`](/api/vue-table-state#usetablerenderer) (Vue) ·
`RowActionsConfig` ([Vue](/api/vue-table#rowactionsconfig), [React](/api/react-table#rowactionsconfig)) ·
[`RowActionsView`](/api/react-table-state) (React) ·
[`RowAttrsHook`](/api/vue-table#rowhookcontext) (Vue) ·
[`RowClassHook`](/api/vue-table#rowhookcontext) (Vue) ·
`RowDeleteOpt` ([Vue](/api/vue-table#rowdeleteopt), [React](/api/react-table#rowdeleteopt)) ·
`RowFact` ([Vue](/api/vue-table-state#usetablegroups), [React](/api/react-table-state#usetablegroups)) ·
`RowFocusTargets` ([Vue](/api/vue-form-controls#removerowkeepingfocus), [React](/api/react-form-controls#focus)) ·
`RowHookContext` ([Vue](/api/vue-table#rowhookcontext), [React](/api/react-table#rowhookcontext)) ·
`RowSelectableHook` ([Vue](/api/vue-table#rowhookcontext), [React](/api/react-table-state)) ·
`RowSelectableVerdict` ([Vue](/api/vue-table-state), [React](/api/react-table-state)) ·
`RowStatusHook` ([Vue](/api/vue-table#cellstatusmap), [React](/api/react-table#cellstatusmap)) ·
[`rowsToPks`](/api/ui-table#selection)

### S

[`sameColumnSet`](/api/ui-table#utilities) ·
[`sameGrouping`](/api/ui-table#resolvegrouping) ·
[`SearchIndexInfo`](/api/ui-tables#metaresponse) ·
`SearchNote` ([Vue](/api/vue-table-state#kpi), [React](/api/react-table-state#kpi)) ·
`SelectAllState` ([Vue](/api/vue-table-state), [React](/api/react-table-state)) ·
[`SelectionMode`](/api/ui-table#selection) ·
[`SelectionPersistence`](/api/vue-table-state) (Vue) ·
[`SelectionQuery`](/api/ui-table#selection) ·
[`selectionQueryOf`](/api/ui-table#selection) ·
`SelectionResetEvent` ([Vue](/api/vue-table-state), [React](/api/react-table-state)) ·
[`selectionSignature`](/api/ui-table#selection) ·
[`SelectOn`](/api/vue-table-state#usetablenavbridge) (Vue) ·
`selectOnFocus` ([Vue](/api/vue-form-controls#selectonfocus), [React](/api/react-form-controls#focus)) ·
[`serializeDraft`](/api/ui-table-presets#presets-local-draft) ·
[`serializeFormSchema`](/api/moost-wf#serializeformschema) ·
[`SerializeFormSchemaOpts`](/api/moost-wf#serializeformschema) ·
[`serverErrors`](/api/ui-forms#servererrors) ·
[`setByPath`](/api/ui#getbypath) ·
`setDefaultClientFactory` ([Vue](/api/vue-table#setdefaultclientfactory), [React](/api/react-table#setdefaultclientfactory), [ui](/api/ui-clients#setdefaultclientfactory)) ·
[`setDefaultOptionalMode`](/api/ui-forms#setdefaultoptionalmode) ·
[`setDefaultValidatorPlugins`](/api/ui-forms#setdefaultvalidatorplugins) ·
[`setMetaCacheIdentity`](/api/ui-clients#setmetacacheidentity) ·
[`setMetaCacheMaxEntries`](/api/ui-clients#retainmetaentry) ·
[`setPresetsCacheMaxAge`](/api/ui-table-presets#presets-session-cache) ·
[`setsEqual`](/api/ui-table#utilities) ·
[`setUiLocale`](/api/ui-values#setuilocale) ·
[`setValueHelpCacheTtl`](/api/ui-value-help#invalidatevaluehelpcache) ·
[`ShadowFieldSpec`](/api/moost-wf#subclassing) ·
`SingleRow` ([Vue](/api/vue-table-state#usetablegroups), [React](/api/react-table-state#usetablegroups)) ·
`SingleRowsOptions` ([Vue](/api/vue-table-state#usetablegroups), [React](/api/react-table-state#usetablegroups)) ·
`SortChoice` ([Vue](/api/vue-table-state#useasgroupingbar), [React](/api/react-table-state#useasgroupingbar)) ·
[`SortControl`](/api/ui-tables#tablequerystate) ·
[`sortersEqual`](/api/ui-table#utilities) ·
[`sortRowsLocally`](/api/ui-table#utilities) ·
[`sparkLine`](/api/ui-table#sparkline) ·
[`SparkLine`](/api/ui-table#sparkline) ·
[`splitDecimalString`](/api/ui-values#decimal-parts) ·
[`splitFilterValues`](/api/ui-table#splitfiltervalues) ·
[`SplitFilterValues`](/api/ui-table#splitfiltervalues) ·
[`stableStringify`](/api/ui-table-presets#presets-dirty-detection) ·
[`STANDARD_PRESET_ID`](/api/ui-table-presets#presets-id-helpers) ·
[`stateToUrlQueryRecord`](/api/ui-table-url#statetourlqueryrecord) ·
[`stateToUrlQueryString`](/api/ui-table-url#statetourlquerystring) ·
[`StorageLike`](/api/vue-table-state#uselocaldraft) (Vue) ·
[`StoredRow`](/api/moost-wf#subclassing) ·
[`stringifySearch`](/api/ui-table-url#parsesearch-stringifysearch) ·
[`styleOf`](/api/react-form) (React) ·
[`SYSTEM_PRESET_PREFIX`](/api/ui-table-presets#presets-id-helpers) ·
[`SystemPreset`](/api/ui-table-presets#presets-system-presets) ·
[`SystemPresetInput`](/api/ui-table-presets#presets-system-presets)

### T

[`TableActionsModel`](/api/ui-tables#tableactionsmodel) ·
`TableChartOptions` ([Vue](/api/vue-table-state#usetablechart), [React](/api/react-table-state#usetablechart)) ·
[`TableCharts`](/api/ui-table#tablecharts) ·
[`TableContext`](/api/vue-table-state#usetablecontext) (Vue) ·
[`TableDef`](/api/ui-tables#tabledef) ·
[`TableGrouping`](/api/ui-table#tablegrouping) ·
[`TableGroupingInput`](/api/ui-table#tablegrouping) ·
`TableGroupsOrSingleRow` ([Vue](/api/vue-table-state#usetablegroups), [React](/api/react-table-state#usetablegroups)) ·
`TableGroupsRow` ([Vue](/api/vue-table-state#usetablegroups), [React](/api/react-table-state#usetablegroups)) ·
`TableKpisOptions` ([Vue](/api/vue-table-state#tablekpisoptions), [React](/api/react-table-state#tablekpisoptions)) ·
[`TableNavBridge`](/api/vue-table-state#usetablenavbridge) (Vue) ·
[`TableQueryState`](/api/ui-tables#tablequerystate) ·
`TableSelection` ([Vue](/api/vue-table-state#tableselection), [React](/api/react-table-state#tableselection)) ·
[`tableShortcuts`](/api/ui-styles#shortcuts) ·
[`TableSource`](/api/vue-table-state#usetablecontext) (Vue) ·
[`TableTotalsOptions`](/api/vue-table-state) (Vue) ·
[`TableTotalsSupport`](/api/ui-tables#tabletotalssupport) ·
[`TableUrlQueryRoute`](/api/vue-table-state#usetableurlquery) (Vue) ·
[`TableUrlQueryRouter`](/api/vue-table-state#usetableurlquery) (Vue) ·
[`TableValuePickers`](/api/vue-table-state#value-pickers) (Vue) ·
[`TagsKey`](/api/ui-forms#list-keys) ·
[`TAsBaseComponentProps`](/api/vue-form#tascomponentprops-v) (Vue) ·
[`TAsCellTypeComponents`](/api/vue-table#createdefaultcelltypes) (Vue) ·
`TAsChangeType` ([Vue](/api/vue-form#asform), [React](/api/react-form)) ·
[`TAsCollapsibleProps`](/api/vue-form#ascollapsible) (Vue) ·
[`TAsCollapsibleSlots`](/api/vue-form#ascollapsible) (Vue) ·
[`TAsComponentEmits`](/api/vue-form#tascomponentprops-v) (Vue) ·
[`TAsComponentProps`](/api/vue-form#tascomponentprops-v) (Vue) ·
`TAsFormError` ([Vue](/api/vue-form#asform), [React](/api/react-form)) ·
`TAsFormSubmitResult` ([Vue](/api/vue-form#useasformreturn), [React](/api/react-form#asformhandle)) ·
`TAsFormValue` ([Vue](/api/vue-form#asform), [React](/api/react-form)) ·
`TAsHiddenError` ([Vue](/api/vue-form#useasformreturn), [React](/api/react-form#useasformstate-select-form)) ·
[`TAsRefSlotProps`](/api/vue-form#asref-slots) (Vue) ·
[`TAsTableControls`](/api/vue-table#tastablecontrols) (Vue) ·
[`TAsTypeComponents`](/api/vue-form#tastypecomponents) (Vue) ·
[`TAsUnionContext`](/api/vue-form#useasunionvariant) (Vue) ·
[`TComputed`](/api/ui-fns#ttablefnscope) ·
[`TCrudOp`](/api/ui-tables#metaresponse) ·
[`TCrudPermissions`](/api/ui-tables#metaresponse) ·
[`TDbActionInfo`](/api/ui-tables#metaresponse) ·
[`TDbActionIntent`](/api/ui-tables#metaresponse) ·
[`TDbActionLevel`](/api/ui-tables#metaresponse) ·
[`TDbActionProcessor`](/api/ui-tables#metaresponse) ·
[`TemporalOptions`](/api/ui-table#createcolumnvalueencoder) ·
[`TemporalShortcut`](/api/ui-table#date-and-time-filters) ·
[`temporalShortcuts`](/api/ui-table#date-and-time-filters) ·
[`TErrorsOf`](/api/ui-forms#terrorsof) ·
[`TFieldEvaluated`](/api/ui-fns#tfieldevaluated) ·
[`TFieldValidatorOptions`](/api/ui-forms) ·
[`TFnScope`](/api/ui-fns#tfnscope) ·
`TFormAction` ([React](/api/react-form#re-exports), [ui](/api/ui-forms#getdeclaredformactions)) ·
[`TFormEntryOptions`](/api/ui-forms#resolveoptions) ·
`TFormRule` ([Vue](/api/vue-form), [React](/api/react-form)) ·
[`TFormValidatorCallOptions`](/api/ui-forms) ·
[`TFormValueResolver`](/api/ui-forms#createformvalueresolver) ·
[`tickText`](/api/ui-table#chartscale) ·
[`TModelRoute`](/api/ui-tables#buildmodelroutes) ·
[`toCsv`](/api/ui-table#tocsv) ·
[`toDate`](/api/ui-values#todate) ·
[`togglePk`](/api/ui-table#selection) ·
[`toMainUnit`](/api/ui-values#tomainunit) ·
[`TOptionalMode`](/api/ui-forms#setdefaultoptionalmode) ·
[`toSmallestUnit`](/api/ui-values#tomainunit) ·
`TotalCell` ([Vue](/api/vue-table-state), [React](/api/react-table-state)) ·
[`TotalEntry`](/api/ui-table#loadtotals) ·
[`TotalFn`](/api/ui-tables#tabletotalssupport) ·
[`TotalFnProps`](/api/vue-table-state#useasgroupingbar) (Vue) ·
[`totalFnsOf`](/api/ui-table#resolvegrouping) ·
`TotalHeader` ([Vue](/api/vue-table-state#usetablegroups), [React](/api/react-table-state#usetablegroups)) ·
`TotalInfo` ([Vue](/api/vue-table-state), [React](/api/react-table-state)) ·
[`totalKey`](/api/ui-table#resolvegrouping) ·
`TotalLine` ([Vue](/api/vue-table-state), [React](/api/react-table-state)) ·
[`TotalList`](/api/vue-table-state#useasgroupingbar) (Vue) ·
[`TotalMeasure`](/api/ui-table#chartscale) ·
`TotalNumber` ([Vue](/api/vue-table-state), [React](/api/react-table-state)) ·
`TotalRow` ([Vue](/api/vue-table-state#useasgroupingbar), [React](/api/react-table-state#useasgroupingbar)) ·
[`TotalsGroup`](/api/ui-table#loadtotals) ·
[`TotalsInput`](/api/ui-table#loadtotals) ·
[`totalSortIssue`](/api/ui-table#loadtotals) ·
[`TotalSortIssue`](/api/ui-table#loadtotals) ·
[`TotalsPage`](/api/ui-table#loadtotals) ·
[`TotalsPlace`](/api/ui-table#loadtotals) ·
`TotalsRow` ([Vue](/api/vue-table-state), [React](/api/react-table-state)) ·
[`TotalsSource`](/api/ui-table#loadtotals) ·
[`totalText`](/api/ui-table#groupfilter) ·
[`toUnoShortcut`](/api/ui-styles#defineshortcuts) ·
[`toWireSnapshot`](/api/ui-table-presets#towiresnapshot) ·
[`TResolveOptions`](/api/ui) ·
[`trimSelection`](/api/ui-table#selection) ·
[`TTableActionInfo`](/api/react-table-state#usetableactions) (React) ·
[`TTableFnScope`](/api/ui-fns#ttablefnscope) ·
[`TValidatorContext`](/api/ui-fns#tvalidatorcontext) ·
[`TVueTableActionInfo`](/api/vue-table-state#usetableactions) (Vue) ·
[`TVunorShortcut`](/api/ui-styles#defineshortcuts) ·
[`TypedClientFactory`](/api/ui-clients#getdefaultclientfactory) ·
[`typedSheet`](/api/ui-table#typedsheet) ·
[`TypedSheet`](/api/ui-table#typedsheet) ·
[`TypedSheetOptions`](/api/ui-table#typedsheet)

### U

[`UI_ARRAY_ADD_LABEL`](/api/ui#annotation-key-constants) ·
[`UI_ARRAY_REMOVE_LABEL`](/api/ui#annotation-key-constants) ·
[`UI_DICT_ATTR`](/api/ui#annotation-key-constants) ·
[`UI_DICT_DESCR`](/api/ui#annotation-key-constants) ·
[`UI_DICT_FILTERABLE`](/api/ui#annotation-key-constants) ·
[`UI_DICT_LABEL`](/api/ui#annotation-key-constants) ·
[`UI_DICT_SEARCHABLE`](/api/ui#annotation-key-constants) ·
[`UI_DICT_SORTABLE`](/api/ui#annotation-key-constants) ·
[`UI_FORM_ACTION`](/api/ui#annotation-key-constants) ·
[`UI_FORM_ATTR`](/api/ui#annotation-key-constants) ·
[`UI_FORM_AUTOCOMPLETE`](/api/ui#annotation-key-constants) ·
[`UI_FORM_CLASSES`](/api/ui#annotation-key-constants) ·
[`UI_FORM_COMPONENT`](/api/ui#annotation-key-constants) ·
[`UI_FORM_DISABLED`](/api/ui#annotation-key-constants) ·
[`UI_FORM_FN_ATTR`](/api/ui#annotation-key-constants) ·
[`UI_FORM_FN_CLASSES`](/api/ui#annotation-key-constants) ·
[`UI_FORM_FN_DESCRIPTION`](/api/ui#annotation-key-constants) ·
[`UI_FORM_FN_DISABLED`](/api/ui#annotation-key-constants) ·
[`UI_FORM_FN_HIDDEN`](/api/ui#annotation-key-constants) ·
[`UI_FORM_FN_HINT`](/api/ui#annotation-key-constants) ·
`UI_FORM_FN_LABEL` ([React](/api/react-form#re-exports), [ui](/api/ui#annotation-key-constants)) ·
[`UI_FORM_FN_OPTIONS`](/api/ui#annotation-key-constants) ·
[`UI_FORM_FN_PLACEHOLDER`](/api/ui#annotation-key-constants) ·
[`UI_FORM_FN_PREFIX`](/api/ui#annotation-key-constants) ·
[`UI_FORM_FN_READONLY`](/api/ui#annotation-key-constants) ·
[`UI_FORM_FN_STYLES`](/api/ui#annotation-key-constants) ·
[`UI_FORM_FN_SUBMIT_DISABLED`](/api/ui#annotation-key-constants) ·
[`UI_FORM_FN_SUBMIT_HIDDEN`](/api/ui#annotation-key-constants) ·
[`UI_FORM_FN_SUBMIT_TEXT`](/api/ui#annotation-key-constants) ·
[`UI_FORM_FN_TITLE`](/api/ui#annotation-key-constants) ·
[`UI_FORM_FN_VALUE`](/api/ui#annotation-key-constants) ·
[`UI_FORM_GRID_COL_SPAN`](/api/ui#annotation-key-constants) ·
[`UI_FORM_GRID_ROW_SPAN`](/api/ui#annotation-key-constants) ·
[`UI_FORM_HIDDEN`](/api/ui#annotation-key-constants) ·
[`UI_FORM_HINT`](/api/ui#annotation-key-constants) ·
[`UI_FORM_LABEL_SINGULAR`](/api/ui#annotation-key-constants) ·
`UI_FORM_OPTIONAL_MODE` ([Vue](/api/vue-form#re-exports), [React](/api/react-form#re-exports), [ui](/api/ui#annotation-key-constants)) ·
[`UI_FORM_OPTIONS`](/api/ui#annotation-key-constants) ·
[`UI_FORM_ORDER`](/api/ui#annotation-key-constants) ·
[`UI_FORM_PLACEHOLDER`](/api/ui#annotation-key-constants) ·
[`UI_FORM_PREFIX`](/api/ui#annotation-key-constants) ·
[`UI_FORM_PREFIX_ICON`](/api/ui#annotation-key-constants) ·
[`UI_FORM_PREFIX_REF`](/api/ui#annotation-key-constants) ·
[`UI_FORM_STYLES`](/api/ui#annotation-key-constants) ·
[`UI_FORM_SUBMIT_HIDDEN`](/api/ui#annotation-key-constants) ·
[`UI_FORM_SUBMIT_TEXT`](/api/ui#annotation-key-constants) ·
[`UI_FORM_SUFFIX`](/api/ui#annotation-key-constants) ·
[`UI_FORM_SUFFIX_ICON`](/api/ui#annotation-key-constants) ·
[`UI_FORM_SUFFIX_REF`](/api/ui#annotation-key-constants) ·
[`UI_FORM_TYPE`](/api/ui#annotation-key-constants) ·
[`UI_FORM_VALIDATE`](/api/ui#annotation-key-constants) ·
[`UI_FORM_VALIDATE_ERROR_CODE`](/api/ui-forms#ui-form-validate-error-code) ·
[`UI_NAV_GROUP`](/api/ui#annotation-key-constants) ·
[`UI_NAV_HIDDEN`](/api/ui#annotation-key-constants) ·
[`UI_NAV_ORDER`](/api/ui#annotation-key-constants) ·
[`UI_TABLE_ATTR`](/api/ui#resolveattrs) ·
[`UI_TABLE_CLASSES`](/api/ui#annotation-key-constants) ·
[`UI_TABLE_COMPONENT`](/api/ui#annotation-key-constants) ·
[`UI_TABLE_EXCLUDE`](/api/ui#annotation-key-constants) ·
[`UI_TABLE_FILL`](/api/ui#annotation-key-constants) ·
[`UI_TABLE_FN_ATTR`](/api/ui#resolveattrs) ·
[`UI_TABLE_FN_CLASSES`](/api/ui#annotation-key-constants) ·
[`UI_TABLE_FN_PREFIX`](/api/ui#annotation-key-constants) ·
[`UI_TABLE_FN_STYLES`](/api/ui#annotation-key-constants) ·
[`UI_TABLE_ORDER`](/api/ui#annotation-key-constants) ·
[`UI_TABLE_PERIOD`](/api/ui#annotation-key-constants) ·
[`UI_TABLE_SELECT_WITH`](/api/ui#annotation-key-constants) ·
[`UI_TABLE_STYLES`](/api/ui#annotation-key-constants) ·
[`UI_TABLE_TOTAL`](/api/ui#annotation-key-constants) ·
[`UI_TABLE_TYPE`](/api/ui#annotation-key-constants) ·
[`UI_TABLE_WIDTH`](/api/ui#annotation-key-constants) ·
[`UI_TYPE`](/api/ui#annotation-key-constants) ·
[`UI_VALUE_LABEL`](/api/ui#annotation-key-constants) ·
[`uiFnsValidatorPlugin`](/api/ui-fns#uifnsvalidatorplugin) ·
`UiStatus` ([Vue](/api/vue-table#cellstatusmap), [React](/api/react-table#cellstatusmap)) ·
`UiStatusAnswer` ([Vue](/api/vue-table#cellstatusmap), [React](/api/react-table#cellstatusmap)) ·
`UiStatusInfo` ([Vue](/api/vue-table#cellstatusmap), [React](/api/react-table#cellstatusmap)) ·
[`UiT`](/api/ui-values#setuilocale) ·
[`UiTextParams`](/api/ui-values#setuilocale) ·
[`UiTranslate`](/api/ui-values#setuilocale) ·
[`unescapeRegex`](/api/ui-table#parsecolumnfilterinput) ·
[`uniqueryFilterToFieldFilters`](/api/ui-table#uniqueryfiltertofieldfilters) ·
[`UnknownFilter`](/api/ui-table#decomposeuniqueryfilter) ·
[`UnsupportedFilter`](/api/ui-table#uniqueryfiltertofieldfilters) ·
[`UnsupportedFilterReason`](/api/ui-table) ·
[`URL_SNAPSHOT_KEY`](/api/ui-table-url#gateowns) ·
[`urlQueryConsumesKey`](/api/ui-table-url#gateowns) ·
[`UrlQueryDefaults`](/api/ui-table-url) ·
[`UrlQueryParseOptions`](/api/ui-table-url) ·
[`UrlQueryRecord`](/api/ui-table-url#statetourlqueryrecord) ·
[`UrlQueryRecordInput`](/api/ui-table-url#urlqueryrecordtostring) ·
[`UrlQueryRecordOptions`](/api/ui-table-url) ·
[`urlQueryRecordToString`](/api/ui-table-url#urlqueryrecordtostring) ·
[`UrlQueryStateLike`](/api/ui-table-url#statetourlquerystring) ·
[`UrlQueryStateSnapshot`](/api/ui-table-url#urlquerystringtostate) ·
[`urlQueryStringToState`](/api/ui-table-url#urlquerystringtostate) ·
[`UrlQuerySync`](/api/ui-table-url#urlquerysync) ·
`useAppPrefs` ([Vue](/api/vue-table-state#useappprefs), [React](/api/react-table-state#useappprefs)) ·
`UseAppPrefsReturn` ([Vue](/api/vue-table-state#useappprefs), [React](/api/react-table-state#useappprefs)) ·
[`useAsActionForm`](/api/react-table-state#dialog-hooks) (React) ·
[`useAsActionItem`](/api/react-table-state#action-props) (React) ·
[`UseAsActionItemReturn`](/api/react-table-state#action-props) (React) ·
[`useAsActionsToolbar`](/api/react-table-state#useasactionstoolbar) (React) ·
`useAsArray` ([Vue](/api/vue-form#useasarray), [React](/api/react-form#useasarray)) ·
`UseAsArrayOptions` ([Vue](/api/vue-form), [React](/api/react-form)) ·
`UseAsArrayReturn` ([Vue](/api/vue-form#useasarray), [React](/api/react-form#useasarray)) ·
`useAsBusyFocus` ([Vue](/api/vue-form-controls#useasbusyfocus-root-busy), [React](/api/react-form-controls#focus)) ·
[`useAsCellComponents`](/api/react-table-state#useastablegrid) (React) ·
`useAsChartList` ([Vue](/api/vue-table-state#useaschartlist), [React](/api/react-table-state#useaschartlist)) ·
`UseAsChartListOptions` ([Vue](/api/vue-table-state#useaschartlist), [React](/api/react-table-state#useaschartlist)) ·
`useAsChartShown` ([Vue](/api/vue-table-state#useaschartshown), [React](/api/react-table-state#useaschartshown)) ·
[`UseAsChartShownReturn`](/api/react-table-state#useaschartshown) (React) ·
[`useAsChipRow`](/api/react-table-state#dialog-hooks) (React) ·
[`useAsColumnMenu`](/api/react-table-state#useascolumnmenu) (React) ·
[`useAsColumnStyles`](/api/react-table-state#useastablegrid) (React) ·
[`useAsConfigDialog`](/api/react-table-state#dialog-hooks) (React) ·
[`useAsConfigTabs`](/api/react-table-state#dialog-hooks) (React) ·
[`useAsConfirm`](/api/react-table-state#dialog-hooks) (React) ·
[`useAsConsentArray`](/api/react-aooth#useasconsentarray) (React) ·
[`UseAsConsentArrayReturn`](/api/react-aooth#useasconsentarray) (React) ·
[`useAsControls`](/api/react-table-state#useastablegrid) (React) ·
[`useAsControlUse`](/api/react-form-controls#helpers-for-controls) (React) ·
[`UseAsControlUseReturn`](/api/react-form-controls#helpers-for-controls) (React) ·
[`useAsCopy`](/api/react-aooth#useascopy) (React) ·
[`UseAsCopyReturn`](/api/react-aooth#useascopy) (React) ·
[`useAsCustomField`](/api/react-form#useascustomfield-options) (React) ·
[`UseAsCustomFieldOptions`](/api/react-form) (React) ·
[`UseAsCustomFieldReturn`](/api/react-form#useascustomfield-options) (React) ·
[`useAsData`](/api/vue-form#useasdata) (Vue) ·
[`UseAsDataReturn`](/api/vue-form#useasdata) (Vue) ·
`useAsDate` ([Vue](/api/vue-form-controls#useasdate-options), [React](/api/react-form-controls#useasdate)) ·
`UseAsDateOptions` ([Vue](/api/vue-form-controls#useasdate-options), [React](/api/react-form-controls#useasdate)) ·
`UseAsDateReturn` ([Vue](/api/vue-form-controls#useasdate-options), [React](/api/react-form-controls#useasdate)) ·
`useAsDecimal` ([Vue](/api/vue-form-controls#useasdecimal), [React](/api/react-form-controls#useasdecimal)) ·
`useAsDecimalInput` ([Vue](/api/vue-form-controls#useasdecimalinput-options), [React](/api/react-form-controls#useasdecimalinput)) ·
[`UseAsDecimalInputOptions`](/api/vue-form-controls) (Vue) ·
`UseAsDecimalInputReturn` ([Vue](/api/vue-form-controls#useasdecimalinput-options), [React](/api/react-form-controls#useasdecimalinput)) ·
`UseAsDecimalOptions` ([Vue](/api/vue-form-controls), [React](/api/react-form-controls)) ·
`UseAsDecimalReturn` ([Vue](/api/vue-form-controls#useasdecimal), [React](/api/react-form-controls#useasdecimal)) ·
`useAsDescendantErrorCounts` ([Vue](/api/vue-form#composables-custom-container-renderers), [React](/api/react-form)) ·
[`useAsDragScroll`](/api/react-table-state#filter-parts) (React) ·
`useAsDropdown` ([Vue](/api/vue-form-controls#useasdropdown), [React](/api/react-form-controls#helpers-for-controls)) ·
[`UseAsDropdownOptions`](/api/react-form-controls#helpers-for-controls) (React) ·
[`UseAsDropdownReturn`](/api/react-form-controls#helpers-for-controls) (React) ·
[`useAsDualInput`](/api/vue-form-controls#useasdualinput) (Vue) ·
[`UseAsDualInputOptions`](/api/vue-form-controls) (Vue) ·
[`UseAsDualInputReturn`](/api/vue-form-controls#useasdualinput) (Vue) ·
`useAsErrorDismiss` ([Vue](/api/vue-form#composables-custom-container-renderers), [React](/api/react-form)) ·
`useAsExportButton` ([Vue](/api/vue-table-state#useasexportbutton), [React](/api/react-table-state#useasexportbutton)) ·
[`UseAsExportButtonOptions`](/api/vue-table-state#useasexportbutton) (Vue) ·
`UseAsExportButtonReturn` ([Vue](/api/vue-table-state#useasexportbutton), [React](/api/react-table-state#useasexportbutton)) ·
`useAsExportDialog` ([Vue](/api/vue-table-state#useasexportdialog), [React](/api/react-table-state#useasexportdialog)) ·
`UseAsExportDialogOptions` ([Vue](/api/vue-table-state#useasexportdialog), [React](/api/react-table-state#useasexportdialog)) ·
`UseAsExportDialogReturn` ([Vue](/api/vue-table-state#useasexportdialog), [React](/api/react-table-state#useasexportdialog)) ·
`useAsFacts` ([Vue](/api/vue-table-state#useasfacts), [React](/api/react-table-state#useasfacts)) ·
`useAsField` ([Vue](/api/vue-form#useasfield), [React](/api/react-form#useasfield)) ·
`UseAsFieldOptions` ([Vue](/api/vue-form), [React](/api/react-form)) ·
`UseAsFieldReturn` ([Vue](/api/vue-form#useasfield-opts), [React](/api/react-form#useasfield)) ·
`useAsFieldScope` ([Vue](/api/vue-form#useasfieldscope), [React](/api/react-form#useasfieldscope)) ·
`UseAsFieldScopeReturn` ([Vue](/api/vue-form#useasfieldscope), [React](/api/react-form#useasfieldscope)) ·
[`useAsFieldShell`](/api/react-form#useasfieldshell-props) (React) ·
[`UseAsFieldShellReturn`](/api/react-form#useasfieldshell-props) (React) ·
[`useAsFilterBar`](/api/react-table-state#filter-parts) (React) ·
[`useAsFilterDialog`](/api/react-table-state#filter-parts) (React) ·
`useAsFilterField` ([Vue](/api/vue-table-state#useasfilterfield), [React](/api/react-table-state#filter-parts)) ·
[`UseAsFilterFieldReturn`](/api/react-table-state#filter-parts) (React) ·
[`useAsFilterFold`](/api/react-table-state#filter-parts) (React) ·
[`useAsFilterInput`](/api/react-table-state#filter-parts) (React) ·
[`useAsFilterValues`](/api/react-table-state#filter-parts) (React) ·
`useAsFocusFirstAfter` ([Vue](/api/vue-form-controls#useasfocusfirstafter), [React](/api/react-form-controls#focus)) ·
[`UseAsFocusFirstAfterReturn`](/api/react-form-controls#focus) (React) ·
[`useAsFocusReturn`](/api/react-form-controls#focus) (React) ·
`useAsForm` ([Vue](/api/vue-form#useasform-options), [React](/api/react-form#useasform-options)) ·
[`useAsFormContext`](/api/react-form#useasformcontext) (React) ·
[`useAsFormDef`](/api/react-form#useasformdef) (React) ·
[`UseAsFormDefOptions`](/api/react-form) (React) ·
[`UseAsFormFieldOptions`](/api/vue-form#useasfield) (Vue) ·
[`UseAsFormFieldReturn`](/api/vue-form#useasfield) (Vue) ·
`UseAsFormOptions` ([Vue](/api/vue-form), [React](/api/react-form)) ·
[`useAsFormPatch`](/api/vue-form#useasformpatch) (Vue) ·
[`UseAsFormReturn`](/api/vue-form#useasformreturn) (Vue) ·
[`useAsFormState`](/api/react-form#useasformstate-select-form) (React) ·
`useAsFullNames` ([Vue](/api/vue-table-state#useasfullnames), [React](/api/react-table-state#useasfullnames)) ·
`useAsGroupingBar` ([Vue](/api/vue-table-state#useasgroupingbar), [React](/api/react-table-state#useasgroupingbar)) ·
`useAsGroupingConfig` ([Vue](/api/vue-table-state#useasgroupingconfig), [React](/api/react-table-state#useasgroupingconfig)) ·
`useAsGroupRowsTable` ([Vue](/api/vue-table-state#useasgrouprowstable), [React](/api/react-table-state#useasgrouprowstable)) ·
[`useAsGroupsStatus`](/api/react-table-state#useasfullnames) (React) ·
`useAsGroupUse` ([Vue](/api/vue-form-controls#useasgroupuse), [React](/api/react-form-controls#helpers-for-controls)) ·
`UseAsGroupUseReturn` ([Vue](/api/vue-form-controls#useasgroupuse), [React](/api/react-form-controls#helpers-for-controls)) ·
[`useAsHeaderLabel`](/api/react-table-state#useastablegrid) (React) ·
`useAsLevel` ([Vue](/api/vue-form#composables-custom-container-renderers), [React](/api/react-form)) ·
`useAsLocale` ([Vue](/api/vue-form#useaslocale-provideaslocale-getter), [React](/api/react-form#useaslocale)) ·
`UseAsLocaleReturn` ([Vue](/api/vue-form#useaslocale-provideaslocale-getter), [React](/api/react-form#useaslocale)) ·
`useAsModelTexts` ([Vue](/api/vue-form#useasmodeltexts), [React](/api/react-form#useasmodeltexts)) ·
[`useAsNestedSections`](/api/react-form#useasnestedsections) (React) ·
[`UseAsNestedSectionsReturn`](/api/react-form#useasnestedsections) (React) ·
[`useAsNestedSectionsStore`](/api/vue-form#useasnestedsections) (Vue) ·
[`useAsNotLoaded`](/api/react-table-state#dialog-hooks) (React) ·
[`useAsNumber`](/api/vue-form-controls#useasnumber-options) (Vue) ·
[`useAsNumberInput`](/api/react-form-controls#useasnumberinput) (React) ·
[`UseAsNumberInputOptions`](/api/react-form-controls) (React) ·
[`UseAsNumberInputReturn`](/api/react-form-controls#useasnumberinput) (React) ·
[`UseAsNumberOptions`](/api/vue-form-controls#useasnumber-options) (Vue) ·
[`UseAsNumberReturn`](/api/vue-form-controls#useasnumber-options) (Vue) ·
`useAsOptionalAddFlow` ([Vue](/api/vue-form-controls#useasfocusfirstafter), [React](/api/react-form-controls#focus)) ·
`UseAsOptionalAddFlowOptions` ([Vue](/api/vue-form-controls#useasfocusfirstafter), [React](/api/react-form-controls#focus)) ·
`UseAsOptionalAddFlowReturn` ([Vue](/api/vue-form-controls#useasfocusfirstafter), [React](/api/react-form-controls#focus)) ·
`useAsOptionalField` ([Vue](/api/vue-form#useasoptionalfield-field), [React](/api/react-form#useasoptionalfield-field)) ·
`UseAsOptionalFieldReturn` ([Vue](/api/vue-form#useasoptionalfield-field), [React](/api/react-form#useasoptionalfield-field)) ·
[`useAsOrderableList`](/api/react-table-state#dialog-hooks) (React) ·
[`useAsOutsidePress`](/api/react-form-controls#helpers-for-controls) (React) ·
`useAsPasskey` ([Vue](/api/vue-aooth#useaspasskey), [React](/api/react-aooth#useaspasskey)) ·
[`UseAsPasskeyProps`](/api/vue-aooth#useaspasskey) (Vue) ·
`UseAsPasskeyReturn` ([Vue](/api/vue-aooth#useaspasskey), [React](/api/react-aooth#useaspasskey)) ·
`useAsPath` ([Vue](/api/vue-form#composables-custom-container-renderers), [React](/api/react-form)) ·
[`UseAsPathReturn`](/api/vue-form#composables-custom-container-renderers) (Vue) ·
[`useAsPicker`](/api/react-form-controls#useaspicker) (React) ·
[`UseAsPickerOptions`](/api/react-form-controls) (React) ·
[`UseAsPickerReturn`](/api/react-form-controls#useaspicker) (React) ·
[`useAsPresetManager`](/api/react-table-state#useaspresetpicker) (React) ·
[`useAsPresetPicker`](/api/react-table-state#useaspresetpicker) (React) ·
[`useAsQrCode`](/api/react-aooth#useasqrcode) (React) ·
[`UseAsQrCodeOptions`](/api/react-aooth#useasqrcode) (React) ·
[`UseAsQrCodeReturn`](/api/react-aooth#useasqrcode) (React) ·
`useAsQuickView` ([Vue](/api/vue-table-state#useasquickview), [React](/api/react-table-state#useasquickview)) ·
`useAsQuickViewName` ([Vue](/api/vue-table-state#useasquickviewname), [React](/api/react-table-state#useasquickviewname)) ·
`useAsQuickViewWindow` ([Vue](/api/vue-table-state#useasquickviewwindow), [React](/api/react-table-state#useasquickviewwindow)) ·
[`useAsRefPicker`](/api/react-form-controls#useasrefpicker) (React) ·
[`UseAsRefPickerOptions`](/api/react-form-controls#useasrefpicker) (React) ·
[`UseAsRefPickerReturn`](/api/react-form-controls#useasrefpicker) (React) ·
[`useAsResidualFilter`](/api/react-table-state#filter-parts) (React) ·
[`useAsRowActions`](/api/react-table-state#useasrowactions) (React) ·
[`UseAsRowActionsOptions`](/api/react-table-state) (React) ·
[`useAsRowCells`](/api/react-table-state#useasrowcells) (React) ·
[`useAsSection`](/api/react-form#useassection-options) (React) ·
[`UseAsSectionOptions`](/api/react-form#useassection-options) (React) ·
[`UseAsSectionReturn`](/api/react-form#useassection-options) (React) ·
[`useAsSelectAll`](/api/react-table-state#useastablegrid) (React) ·
[`useAsSelectionBanner`](/api/react-table-state#useasselectionbanner) (React) ·
[`UseAsSelectionBannerReturn`](/api/react-table-state#useasselectionbanner) (React) ·
[`useAsSibling`](/api/react-form) (React) ·
[`useAsSorterList`](/api/react-table-state#dialog-hooks) (React) ·
[`useAsSsoProviders`](/api/react-aooth#useasssoproviders) (React) ·
[`UseAsSsoProvidersReturn`](/api/react-aooth#useasssoproviders) (React) ·
[`useAsTableGrid`](/api/react-table-state#useastablegrid) (React) ·
[`UseAsTableGridOptions`](/api/react-table-state#useastablegrid) (React) ·
[`useAsTableHeader`](/api/react-table-state#useastablegrid) (React) ·
[`useAsTableLayout`](/api/react-table-state#useastablegrid) (React) ·
[`useAsTableMaps`](/api/react-table-state#useastablegrid) (React) ·
[`useAsTableProps`](/api/react-table-state#useastablegrid) (React) ·
[`useAsTableRows`](/api/react-table-state#useastablegrid) (React) ·
[`useAsTableStatus`](/api/react-table-state#useastablegrid) (React) ·
[`useAsTags`](/api/react-form-controls#useastags) (React) ·
[`UseAsTagsOptions`](/api/react-form-controls#useastags) (React) ·
[`UseAsTagsReturn`](/api/react-form-controls#useastags) (React) ·
[`useAsTemporalValue`](/api/react-table-state#filter-parts) (React) ·
[`useAsTextInput`](/api/react-form-controls#useastextinput) (React) ·
[`UseAsTextInputOptions`](/api/react-form-controls#useastextinput) (React) ·
[`UseAsTextInputReturn`](/api/react-form-controls#useastextinput) (React) ·
`useAsTriStateCheckbox` ([Vue](/api/vue-form-controls#useastristatecheckbox), [React](/api/react-form-controls#useastristatecheckbox)) ·
`UseAsTriStateCheckboxOptions` ([Vue](/api/vue-form-controls#useastristatecheckbox), [React](/api/react-form-controls#useastristatecheckbox)) ·
`UseAsTriStateCheckboxReturn` ([Vue](/api/vue-form-controls#useastristatecheckbox), [React](/api/react-form-controls#useastristatecheckbox)) ·
`useAsTuple` ([Vue](/api/vue-form#useastuple), [React](/api/react-form#useastuple)) ·
`UseAsTupleOptions` ([Vue](/api/vue-form#useastuple), [React](/api/react-form#useastuple)) ·
`UseAsTupleReturn` ([Vue](/api/vue-form#useastuple), [React](/api/react-form#useastuple)) ·
`useAsTypeMap` ([Vue](/api/vue-form#composables-custom-container-renderers), [React](/api/react-form)) ·
`UseAsTypeMapReturn` ([Vue](/api/vue-form#composables-custom-container-renderers), [React](/api/react-form)) ·
`useAsUnion` ([Vue](/api/vue-form#useasunion), [React](/api/react-form#useasunion)) ·
`UseAsUnionOptions` ([Vue](/api/vue-form#useasunion), [React](/api/react-form#useasunion)) ·
`UseAsUnionReturn` ([Vue](/api/vue-form#useasunion), [React](/api/react-form#useasunion)) ·
`useAsUnionVariant` ([Vue](/api/vue-form#useasunionvariant), [React](/api/react-form#useasunionvariant)) ·
[`useAsValueAt`](/api/react-form) (React) ·
[`UseAsValueAtReturn`](/api/react-form) (React) ·
`useAsValueHelp` ([Vue](/api/vue-form-controls#useasvaluehelp), [React](/api/react-form-controls#useasvaluehelp)) ·
`UseAsValueHelpOptions` ([Vue](/api/vue-form-controls), [React](/api/react-form-controls)) ·
`UseAsValueHelpReturn` ([Vue](/api/vue-form-controls#useasvaluehelp), [React](/api/react-form-controls#useasvaluehelp)) ·
[`useAsValueHelpToolbar`](/api/react-table-state#filter-parts) (React) ·
[`useAsValuePicker`](/api/react-table-state#filter-parts) (React) ·
`useAsVisibleFields` ([Vue](/api/vue-form#composables-custom-container-renderers), [React](/api/react-form)) ·
[`useAsWindowScrollbar`](/api/react-table-state#useaswindowtablegrid) (React) ·
[`useAsWindowTableGrid`](/api/react-table-state#useaswindowtablegrid) (React) ·
[`useAtscriptWf`](/api/moost-wf#useatscriptwf-type-opts) ·
[`UseAtscriptWfOpts`](/api/moost-wf#useatscriptwf-type-opts) ·
[`useCellItems`](/api/react-table-state#value-texts) (React) ·
`useCellLocale` ([Vue](/api/vue-table-state#value-texts), [React](/api/react-table-state#value-texts)) ·
[`UseCellLocaleReturn`](/api/react-table-state#value-texts) (React) ·
[`useCellStatus`](/api/react-table-state#value-texts) (React) ·
`useCellText` ([Vue](/api/vue-table-state#value-texts), [React](/api/react-table-state#value-texts)) ·
`useConditionFormat` ([Vue](/api/vue-table-state#useconditionformat), [React](/api/react-table-state#useconditionformat)) ·
[`UseConditionFormatReturn`](/api/react-table-state#useconditionformat) (React) ·
`useDistinctPicker` ([Vue](/api/vue-table-state#usedistinctpicker), [React](/api/react-table-state#usedistinctpicker)) ·
[`UseDistinctPickerReturn`](/api/react-table-state#usedistinctpicker) (React) ·
`useFilterSummary` ([Vue](/api/vue-table-state#usefiltersummary), [React](/api/react-table-state#usefiltersummary)) ·
[`UseFilterSummaryReturn`](/api/react-table-state#usefiltersummary) (React) ·
[`useLocalDraft`](/api/vue-table-state#uselocaldraft) (Vue) ·
[`UseLocalDraftReturn`](/api/vue-table-state#uselocaldraft) (Vue) ·
`useNetworkStatus` ([Vue](/api/vue-table-state#usenetworkstatus), [React](/api/react-table-state#usenetworkstatus)) ·
`usePresets` ([Vue](/api/vue-table-state#usepresets), [React](/api/react-table-state#usepresets)) ·
[`USER_CONF_PREFIX`](/api/ui-table-presets#presets-id-helpers) ·
[`UserConfData`](/api/ui-table-presets#presets-application-types) ·
[`userConfId`](/api/ui-table-presets#presets-id-helpers) ·
[`userText`](/api/ui-values#usertext) ·
[`UserTextT`](/api/ui-values#usertext) ·
`useTable` ([Vue](/api/vue-table-state#usetable), [React](/api/react-table-state#usetable)) ·
`useTableActions` ([Vue](/api/vue-table-state#usetableactions), [React](/api/react-table-state#usetableactions)) ·
`useTableChart` ([Vue](/api/vue-table-state#usetablechart), [React](/api/react-table-state#usetablechart)) ·
[`useTableComponent`](/api/vue-table#usetablecomponent) (Vue) ·
`useTableContext` ([Vue](/api/vue-table-state#usetablecontext), [React](/api/react-table-state#usetablecontext)) ·
[`useTableContextOptional`](/api/vue-table-state#usetablecontext) (Vue) ·
`useTableExport` ([Vue](/api/vue-table-state#usetableexport), [React](/api/react-table-state#usetableexport)) ·
`UseTableExportReturn` ([Vue](/api/vue-table-state#usetableexport), [React](/api/react-table-state#usetableexport)) ·
`useTableFilter` ([Vue](/api/vue-table-state#usetablefilter), [React](/api/react-table-state#usetablefilter)) ·
[`UseTableFilterReturn`](/api/react-table-state#usetablefilter) (React) ·
`useTableGroups` ([Vue](/api/vue-table-state#usetablegroups), [React](/api/react-table-state#usetablegroups)) ·
`useTableKpis` ([Vue](/api/vue-table-state#usetablekpis), [React](/api/react-table-state#usetablekpis)) ·
`UseTableKpisReturn` ([Vue](/api/vue-table-state#kpi), [React](/api/react-table-state#kpi)) ·
`useTableNavBridge` ([Vue](/api/vue-table-state#usetablenavbridge), [React](/api/react-table-state#usetablenavbridge)) ·
[`UseTableNavBridgeOptions`](/api/react-table-state) (React) ·
[`UseTableNavBridgeReturn`](/api/react-table-state#usetablenavbridge) (React) ·
`useTableOfflineNote` ([Vue](/api/vue-table-state#usenetworkstatus), [React](/api/react-table-state#usenetworkstatus)) ·
`UseTableOptions` ([Vue](/api/vue-table-state#usetable), [React](/api/react-table-state#usetable)) ·
`useTableRenderer` ([Vue](/api/vue-table-state#usetablerenderer), [React](/api/react-table-state#usetablerenderer)) ·
`useTableSearch` ([Vue](/api/vue-table-state#usetablesearch), [React](/api/react-table-state#usetablesearch)) ·
[`UseTableSearchReturn`](/api/react-table-state#usetablesearch) (React) ·
[`useTableState`](/api/react-table-state#usetablestate) (React) ·
`useTableTotals` ([Vue](/api/vue-table-state#usetabletotals), [React](/api/react-table-state#usetabletotals)) ·
[`UseTableTotalsOptions`](/api/react-table-state) (React) ·
`UseTableTotalsReturn` ([Vue](/api/vue-table-state), [React](/api/react-table-state)) ·
`useTableUrlQuery` ([Vue](/api/vue-table-state#usetableurlquery), [React](/api/react-table-state#usetableurlquery)) ·
[`UseTableUrlQueryReturn`](/api/react-table-state#usetableurlquery) (React) ·
[`useTracked`](/api/react-form#following-the-state) (React) ·
`useValueHelpTable` ([Vue](/api/vue-table-state#usevaluehelptable), [React](/api/react-table-state#usevaluehelptable)) ·
`UseValueHelpTableOptions` ([Vue](/api/vue-table-state), [React](/api/react-table-state)) ·
`useValueHelpTexts` ([Vue](/api/vue-form#usevaluehelptexts), [React](/api/react-form#usevaluehelptexts)) ·
`UseValueHelpTextsReturn` ([Vue](/api/vue-form#usevaluehelptexts), [React](/api/react-form#usevaluehelptexts)) ·
[`useWfFinish`](/api/react-wf#usewffinish-options) (React) ·
[`UseWfFinishOptions`](/api/react-wf#usewffinish-options) (React) ·
[`UseWfFinishReturn`](/api/react-wf#usewffinish-options) (React) ·
[`useWfFocus`](/api/react-wf#usewffocus) (React) ·
`useWfForm` ([Vue](/api/vue-wf#composable-usewfform), [React](/api/react-wf#usewfform-options)) ·
[`useWfFormContext`](/api/react-wf#usewfformcontext) (React) ·
`UseWfFormOptions` ([Vue](/api/vue-wf#usewfformoptions), [React](/api/react-wf#usewfformoptions)) ·
[`UseWfFormReturn`](/api/vue-wf#usewfformreturn) (Vue) ·
[`useWfFormState`](/api/react-wf#usewfformstate-select-wf) (React)

### V

[`validatorErrorsToMap`](/api/ui-forms#errors) ·
[`VALUE_HELP_OPTIONS_CAP`](/api/ui-value-help#valuehelpdropdown) ·
[`ValueHelpClient`](/api/ui-value-help#valuehelpclient) ·
[`valueHelpColumns`](/api/ui-value-help#valuehelpcolumns) ·
[`valueHelpDropdown`](/api/ui-value-help#valuehelpdropdown) ·
[`valueHelpFills`](/api/ui-value-help#valuehelpfills) ·
[`ValueHelpFillWrite`](/api/ui-value-help#valuehelpfills) ·
[`ValueHelpInfo`](/api/ui-value-help#valuehelpinfo) ·
[`valueHelpKey`](/api/ui-value-help#valuehelpkey) ·
[`valueHelpOptions`](/api/ui-value-help#valuehelpdropdown) ·
[`ValueHelpResult`](/api/ui-value-help#valuehelpsource) ·
[`valueHelpRowText`](/api/ui-value-help#valuehelprowtext) ·
[`valueHelpScope`](/api/ui-value-help#valuehelpscope) ·
[`ValueHelpScope`](/api/ui-value-help#valuehelpscope) ·
[`ValueHelpSearchOptions`](/api/ui-value-help) ·
[`valueHelpSelect`](/api/ui-value-help#valuehelpselect) ·
[`valueHelpSource`](/api/ui-value-help#valuehelpsource) ·
[`ValueHelpSource`](/api/ui-value-help#valuehelpsource) ·
[`ValueHelpSourceOptions`](/api/ui-value-help) ·
[`valueHelpText`](/api/ui-value-help#valuehelptext) ·
[`ValueLabel`](/api/ui-values#arrangetext) ·
[`ValueLabelArrangement`](/api/ui-values#arrangetext) ·
[`valueLabelOf`](/api/ui-values#arrangetext) ·
[`valuePickerMode`](/api/ui-value-help#valuepickermode) ·
[`ValuePickerMode`](/api/ui-value-help#valuepickermode) ·
[`ValueText`](/api/ui-value-help#valuehelptext) ·
`variantLabel` ([Vue](/api/vue-form#useasunionvariant), [React](/api/react-form#useasunionvariant), [ui](/api/ui-forms#variantlabel))

### W

[`WF_ACTION_WITH_DATA`](/api/ui#annotation-key-constants) ·
[`WfAction`](/api/moost-wf#wfaction-form) ·
`WfActionRequest` ([Vue](/api/vue-wf#wffinished), [React](/api/react-wf#wffinished), [moost-wf](/api/moost-wf#wffinished)) ·
`WfButton` ([Vue](/api/vue-wf#wffinished), [React](/api/react-wf#wffinished), [moost-wf](/api/moost-wf#wffinished)) ·
`WfFinished` ([Vue](/api/vue-wf#wffinished), [React](/api/react-wf#wffinished), [moost-wf](/api/moost-wf#wffinished)) ·
`WfFormError` ([Vue](/api/vue-wf#wfformerror), [React](/api/react-wf#wfformerror)) ·
[`WfInput`](/api/moost-wf#wfinput) ·
`WfMessage` ([Vue](/api/vue-wf#wffinished), [React](/api/react-wf#wffinished), [moost-wf](/api/moost-wf#wffinished)) ·
`WfNext` ([Vue](/api/vue-wf#wffinished), [React](/api/react-wf#wffinished), [moost-wf](/api/moost-wf#wffinished)) ·
[`wfShortcuts`](/api/ui-styles#shortcuts) ·
[`withStableOrder`](/api/ui-table#collectexportrows)

### X

[`XLSX_MAX_ROWS`](/api/ui-table#createxlsx) ·
[`XLSX_TYPE`](/api/ui-table#createxlsx) ·
[`XlsxBook`](/api/ui-table#createxlsx) ·
[`XlsxCell`](/api/ui-table#createxlsx) ·
[`XlsxColumn`](/api/ui-table#createxlsx) ·
[`XlsxFormat`](/api/ui-table#createxlsx) ·
[`XlsxOptions`](/api/ui-table#createxlsx) ·
[`XlsxRowStyle`](/api/ui-table#createxlsx) ·
[`XlsxSheet`](/api/ui-table#createxlsx) ·
[`XlsxSheetOptions`](/api/ui-table#createxlsx) ·
[`XlsxValue`](/api/ui-table#createxlsx)

<!-- /generated -->
