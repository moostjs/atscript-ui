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
`ActionBuckets` ([Vue](/api/vue-table), [React](/api/react-table)) ·
[`ActionFormRequest`](/api/react-table) (React) ·
[`ActionFormState`](/api/vue-table) (Vue) ·
[`ActionGate`](/api/react-table) (React) ·
`actionIdentifiers` ([Vue](/api/vue-table), [React](/api/react-table)) ·
[`ActionMenuItem`](/api/react-table) (React) ·
`ActionQueryTarget` ([Vue](/api/vue-table), [React](/api/react-table)) ·
`ActionResult` ([Vue](/api/vue-table), [React](/api/react-table)) ·
`ActionSelectionTarget` ([Vue](/api/vue-table), [React](/api/react-table)) ·
[`ActionsLevel`](/api/react-table) (React) ·
[`ActionTriggerOpts`](/api/vue-table) (Vue) ·
[`actionTriggerProps`](/api/react-table) (React) ·
[`ActionVerdict`](/api/react-table) (React) ·
[`ActivePresetView`](/api/react-table) (React) ·
[`addTag`](/api/ui-forms#list-keys) ·
[`allShortcuts`](/api/ui-styles#shortcuts) ·
[`aoothShortcuts`](/api/ui-styles#shortcuts) ·
[`APP_CONF_PREFIX`](/api/ui-table#presets-id-helpers) ·
[`AppConfData`](/api/ui-table#presets-application-types) ·
[`appConfId`](/api/ui-table#presets-id-helpers) ·
[`applyFormChanges`](/api/ui-forms#applyformchanges) ·
`applyRowsGate` ([Vue](/api/vue-table), [React](/api/react-table)) ·
[`ApplyUrlQueryOptions`](/api/react-table) (React) ·
[`AppPrefsClient`](/api/ui-table) ·
[`AppPrefsClientConfig`](/api/ui-table) ·
[`AppPrefsLoadResult`](/api/ui-table) ·
[`arrangeText`](/api/ui-values#arrangetext) ·
[`arraysEqual`](/api/ui-table) ·
[`AS_PRESETS_APP`](/api/vue-table) (Vue) ·
[`AS_UI_MESSAGES`](/api/ui-values#as-ui-messages) ·
`AsAction` ([Vue](/api/vue-form#asaction), [React](/api/react-form#asaction)) ·
`AsActionFormDialog` ([Vue](/api/vue-table), [React](/api/react-table)) ·
[`asActionFormShortcuts`](/api/ui-styles#by-component) ·
[`AsActionFormState`](/api/react-table) (React) ·
[`AsActionInvokeOptions`](/api/react-table) (React) ·
[`asActionShortcuts`](/api/ui-styles#by-component) ·
[`AsActionTriggerOptions`](/api/react-table) (React) ·
[`AsActionTriggers`](/api/react-table) (React) ·
`AsArray` ([Vue](/api/vue-form#fields), [React](/api/react-form#fields)) ·
[`AsArrayRow`](/api/react-form#useasarray) (React) ·
[`asArrayShortcuts`](/api/ui-styles#by-component) ·
[`AsBaseUnoConfigOptions`](/api/ui-styles#createasbaseunoconfig) ·
`AsCellArray` ([Vue](/api/vue-table#tier-2-cells), [React](/api/react-table)) ·
[`AsCellComponent`](/api/react-table) (React) ·
[`AsCellComponentProps`](/api/react-table) (React) ·
`AsCellDate` ([Vue](/api/vue-table#tier-2-cells), [React](/api/react-table)) ·
`AsCellJson` ([Vue](/api/vue-table#tier-2-cells), [React](/api/react-table)) ·
[`AsCellLocaleProvider`](/api/react-table) (React) ·
[`AsCellLocaleProviderProps`](/api/react-table) (React) ·
`AsCellNumber` ([Vue](/api/vue-table#tier-2-cells), [React](/api/react-table)) ·
[`AsCells`](/api/react-table) (React) ·
[`asCellShortcuts`](/api/ui-styles#by-component) ·
[`AsCellState`](/api/react-table) (React) ·
[`AsCellTypeComponents`](/api/react-table) (React) ·
`AsCellUnion` ([Vue](/api/vue-table#tier-2-cells), [React](/api/react-table)) ·
`AsCheckbox` ([Vue](/api/vue-form#fields), [React](/api/react-form#fields)) ·
[`asCheckboxRadioShortcuts`](/api/ui-styles#by-component) ·
`AsCollapsible` ([Vue](/api/vue-form#ascollapsible), [React](/api/react-form#ascollapsible)) ·
[`asCollapsibleShortcuts`](/api/ui-styles#by-component) ·
`AsColumnMenu` ([Vue](/api/vue-table), [React](/api/react-table)) ·
[`AsColumnMenuProps`](/api/react-table) (React) ·
[`asColumnMenuShortcuts`](/api/ui-styles#by-component) ·
[`AsComponentName`](/api/ui-styles) ·
[`AsComponentProps`](/api/react-form#ascomponentprops-v) (React) ·
[`AsConditionKeys`](/api/react-table) (React) ·
`AsConfigDialog` ([Vue](/api/vue-table), [React](/api/react-table)) ·
[`asConfigDialogShortcuts`](/api/ui-styles#by-component) ·
[`asConfigTabShortcuts`](/api/ui-styles#by-component) ·
`AsConfirmDialog` ([Vue](/api/vue-table), [React](/api/react-table)) ·
[`asConfirmDialogShortcuts`](/api/ui-styles#by-component) ·
`AsConsentArray` ([Vue](/api/vue-aooth#component-asconsentarray), [React](/api/react-aooth#asconsentarray)) ·
`AsConsentArrayItem` ([Vue](/api/vue-aooth#component-asconsentarray), [React](/api/react-aooth#asconsentarray)) ·
[`AsConsentArrayRow`](/api/react-aooth#useasconsentarray) (React) ·
[`asConsentArrayShortcuts`](/api/ui-styles#by-component) ·
[`AsControlsOf`](/api/react-table) (React) ·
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
[`AsExtractorOptions`](/api/ui-styles#component-class-maps) ·
`AsField` ([Vue](/api/vue-form#asfield), [React](/api/react-form#asfield)) ·
[`AsFieldComponent`](/api/react-form#astypecomponents) (React) ·
[`AsFieldComponents`](/api/react-form#astypecomponents) (React) ·
[`AsFieldScope`](/api/react-form#asfieldscope) (React) ·
`AsFieldShell` ([Vue](/api/vue-form#asfieldshell), [React](/api/react-form#asfieldshell)) ·
[`AsFieldShellState`](/api/react-form#asfieldshell) (React) ·
[`asFieldShortcuts`](/api/ui-styles#by-component) ·
[`AsFieldsSelectorProps`](/api/react-table) (React) ·
`AsFilterDialog` ([Vue](/api/vue-table), [React](/api/react-table)) ·
[`asFilterDialogShortcuts`](/api/ui-styles#by-component) ·
`AsFilterField` ([Vue](/api/vue-table), [React](/api/react-table)) ·
[`AsFilterFieldProps`](/api/react-table) (React) ·
[`asFilterFieldShortcuts`](/api/ui-styles#by-component) ·
`AsFilterInput` ([Vue](/api/vue-table), [React](/api/react-table)) ·
[`AsFilterInputProps`](/api/react-table) (React) ·
`AsFilters` ([Vue](/api/vue-table), [React](/api/react-table)) ·
[`AsFiltersProps`](/api/react-table) (React) ·
[`asFiltersShortcuts`](/api/ui-styles#by-component) ·
[`AsFilterValueHelpProps`](/api/react-table) (React) ·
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
[`AsGrid`](/api/react-table) (React) ·
[`AsGridOptions`](/api/react-table) (React) ·
[`AsGroupUseProps`](/api/react-form-controls#helpers-for-controls) (React) ·
[`AsHeaderCellView`](/api/react-table) (React) ·
[`AsHeaders`](/api/react-table) (React) ·
`AsInput` ([Vue](/api/vue-form#fields), [React](/api/react-form-controls#useastextinput)) ·
`AsIterator` ([Vue](/api/vue-form#asiterator), [React](/api/react-form#asiterator)) ·
[`AsLocaleProvider`](/api/react-form#aslocaleprovider) (React) ·
`AsMultiSelect` ([Vue](/api/vue-form#fields), [React](/api/react-form#asmultiselect)) ·
[`asMultiSelectShortcuts`](/api/ui-styles#by-component) ·
`AsNestedSectionsStore` ([Vue](/api/vue-form#useasnestedsections), [React](/api/react-form#useasnestedsections)) ·
[`asNoDataShortcuts`](/api/ui-styles#by-component) ·
`AsNumber` ([Vue](/api/vue-form#fields), [React](/api/react-form#fields)) ·
[`AsNumberInputProps`](/api/react-form-controls#useasnumberinput) (React) ·
`AsObject` ([Vue](/api/vue-form#fields), [React](/api/react-form#fields)) ·
[`asObjectShortcuts`](/api/ui-styles#by-component) ·
[`asOrderableListShortcuts`](/api/ui-styles#by-component) ·
[`asPageShortcuts`](/api/ui-styles#by-component) ·
`AsParagraph` ([Vue](/api/vue-form#fields), [React](/api/react-form#fields)) ·
`AsPasswordPolicyResult` ([Vue](/api/vue-aooth#evaluatepasswordpolicies), [React](/api/react-aooth#evaluatepasswordpolicies)) ·
`AsPasswordRules` ([Vue](/api/vue-aooth#component-aspasswordrules), [React](/api/react-aooth#aspasswordrules)) ·
`AsPasswordRulesPolicy` ([Vue](/api/vue-aooth#component-aspasswordrules), [React](/api/react-aooth#aspasswordrules)) ·
[`asPasswordRulesShortcuts`](/api/ui-styles#by-component) ·
[`AspectGate`](/api/ui-table) ·
[`AspectMask`](/api/ui-table) ·
[`AsPickerOptionProps`](/api/react-form-controls#useaspicker) (React) ·
[`AsPickerPopup`](/api/react-form#aspickerpopup) (React) ·
[`AsPresetConfig`](/api/react-table) (React) ·
`AsPresetDialog` ([Vue](/api/vue-table), [React](/api/react-table)) ·
[`asPresetDialogShortcuts`](/api/ui-styles#by-component) ·
[`AsPresetEntry`](/api/moost-ui-presets#aspresetentry) ·
[`AsPresetEntryData`](/api/ui-table#presets-application-types) ·
[`AsPresetEntryRow`](/api/ui-table#presets-application-types) ·
`AsPresetPicker` ([Vue](/api/vue-table), [React](/api/react-table)) ·
[`asPresetPickerShortcuts`](/api/ui-styles#by-component) ·
[`AsPresetsAppProvider`](/api/react-table) (React) ·
[`AsPresetsAppProviderProps`](/api/react-table) (React) ·
[`AsPresetSaveAs`](/api/react-table) (React) ·
[`AsPresetsController`](/api/moost-ui-presets#aspresetscontroller) ·
[`AsPresetsErrorCode`](/api/ui-table#presets-application-types) ·
[`asPresetVunor`](/api/ui-styles#aspresetvunor) ·
[`AsPresetVunorOptions`](/api/ui-styles) ·
`AsQrCode` ([Vue](/api/vue-aooth#component-asqrcode), [React](/api/react-aooth#asqrcode)) ·
[`asQrCodeShortcuts`](/api/ui-styles#by-component) ·
`AsRadio` ([Vue](/api/vue-form#fields), [React](/api/react-form#fields)) ·
`AsRef` ([Vue](/api/vue-form#asref-slots), [React](/api/react-form#asref)) ·
`AsRefPicker` ([Vue](/api/vue-table), [React](/api/react-table)) ·
[`AsRefPickerProps`](/api/react-table) (React) ·
[`AsRefPickerRow`](/api/react-form-controls#useasrefpicker) (React) ·
[`asRefPickerShortcuts`](/api/ui-styles#by-component) ·
[`AsRefRenderState`](/api/react-form#asref) (React) ·
[`asRefShortcuts`](/api/ui-styles#by-component) ·
`AsResidualFilter` ([Vue](/api/vue-table), [React](/api/react-table)) ·
[`AsResidualFilterProps`](/api/react-table) (React) ·
[`asResidualFilterShortcuts`](/api/ui-styles#by-component) ·
[`AsResolver`](/api/ui-styles#asresolver) ·
`AsRowActions` ([Vue](/api/vue-table), [React](/api/react-table)) ·
[`AsRowActionsProps`](/api/react-table) (React) ·
[`asRowActionsShortcuts`](/api/ui-styles#by-component) ·
[`AsRowsPage`](/api/react-table) (React) ·
[`AsRowView`](/api/react-table) (React) ·
`AsSelect` ([Vue](/api/vue-form#fields), [React](/api/react-form#fields)) ·
[`asSelectionBannerShortcuts`](/api/ui-styles#by-component) ·
`AsServedTexts` ([Vue](/api/vue-form#getasservedtexts), [React](/api/react-form#aslocaleprovider)) ·
[`AsSorterEntry`](/api/react-table) (React) ·
[`AsSortersConfigProps`](/api/react-table) (React) ·
[`asSorterShortcuts`](/api/ui-styles#by-component) ·
`AsSsoProvider` ([Vue](/api/vue-aooth#component-asssoproviders), [React](/api/react-aooth#asssoproviders)) ·
`AsSsoProviders` ([Vue](/api/vue-aooth#component-asssoproviders), [React](/api/react-aooth#asssoproviders)) ·
[`asSsoProvidersShortcuts`](/api/ui-styles#by-component) ·
`AsTable` ([Vue](/api/vue-table), [React](/api/react-table)) ·
`AsTableActions` ([Vue](/api/vue-table), [React](/api/react-table)) ·
[`AsTableActionsHandle`](/api/react-table) (React) ·
[`AsTableActionsProps`](/api/react-table) (React) ·
[`asTableActionsShortcuts`](/api/ui-styles#by-component) ·
[`AsTableActionsState`](/api/react-table) (React) ·
`AsTableCellValue` ([Vue](/api/vue-table#tier-2-cells), [React](/api/react-table)) ·
[`AsTableControls`](/api/react-table) (React) ·
[`AsTableErrorKind`](/api/react-table) (React) ·
[`AsTableEvent`](/api/react-table) (React) ·
[`AsTableHandle`](/api/react-table) (React) ·
`AsTableHeaderCell` ([Vue](/api/vue-table), [React](/api/react-table)) ·
[`AsTableHeaderCellProps`](/api/react-table) (React) ·
[`AsTableMaps`](/api/react-table) (React) ·
[`AsTableModelProps`](/api/react-table) (React) ·
[`AsTableModels`](/api/react-table) (React) ·
[`AsTablePresetHandle`](/api/react-table) (React) ·
[`AsTablePresetState`](/api/react-table) (React) ·
[`AsTableProps`](/api/react-table) (React) ·
[`AsTableRenderProps`](/api/react-table) (React) ·
`AsTableRoot` ([Vue](/api/vue-table), [React](/api/react-table)) ·
[`AsTableRootProps`](/api/react-table) (React) ·
[`asTableShortcuts`](/api/ui-styles#by-component) ·
[`AsTableUrlQueryAdapter`](/api/react-table) (React) ·
[`AsTextInputProps`](/api/react-form-controls#useastextinput) (React) ·
`AsTime` ([Vue](/api/vue-form#fields), [React](/api/react-form#fields)) ·
`AsTuple` ([Vue](/api/vue-form#fields), [React](/api/react-form#fields)) ·
[`AsTuplePosition`](/api/react-form#useastuple) (React) ·
[`AsTypeComponents`](/api/react-form#astypecomponents) (React) ·
[`AsUiMessageCode`](/api/ui-values#as-ui-messages) ·
`AsUnion` ([Vue](/api/vue-form#fields), [React](/api/react-form#fields)) ·
[`AsUnionVariant`](/api/react-form#useasunion) (React) ·
`AsValueHelpDialog` ([Vue](/api/vue-table), [React](/api/react-table)) ·
[`AsValueHelpDialogProps`](/api/react-table) (React) ·
[`asValueHelpDialogShortcuts`](/api/ui-styles#by-component) ·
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
[`AsWindowGrid`](/api/react-table) (React) ·
[`asWindowScrollbarShortcuts`](/api/ui-styles#by-component) ·
[`asWindowSkeletonShortcuts`](/api/ui-styles#by-component) ·
`AsWindowTable` ([Vue](/api/vue-table), [React](/api/react-table)) ·
[`AsWindowTableProps`](/api/react-table) (React) ·
[`asWindowTableShortcuts`](/api/ui-styles#by-component)

### B

[`bakedIcons`](/api/ui-styles#bakedicons) ·
[`blockStartFor`](/api/ui-table) ·
[`buildDescendantErrorCounts`](/api/ui-forms#errors) ·
[`buildFormDiff`](/api/ui-forms#buildformdiff) ·
[`buildFormRebase`](/api/ui-forms#buildformrebase) ·
[`buildGridClasses`](/api/ui#grid-layout) ·
[`buildModelRoutes`](/api/ui-tables#buildmodelroutes) ·
[`buildTableQuery`](/api/ui-table) ·
[`BuildTableQueryOptions`](/api/ui-table)

### C

[`cachedPresetCapabilities`](/api/ui-table) ·
[`cachedPresetRows`](/api/ui-table) ·
[`canonicalPresetSnapshot`](/api/ui-table#presets-dirty-detection) ·
[`cellAsString`](/api/ui-table) ·
[`CellBindings`](/api/vue-table) (Vue) ·
[`cellDate`](/api/ui-table) ·
[`CellLocale`](/api/vue-table) (Vue) ·
[`CellTextOptions`](/api/ui-table) ·
[`CellTexts`](/api/ui-table) ·
[`clampTopIndex`](/api/ui-table) ·
[`classOf`](/api/react-form) (React) ·
[`clearKeepingFocus`](/api/react-form-controls#focus) (React) ·
[`clearTableCache`](/api/vue-table) (Vue) ·
[`ClientFactory`](/api/ui-clients#clientfactory) ·
[`ClientFactoryOptions`](/api/ui-clients#clientfactory) ·
[`ClientLike`](/api/ui-clients#clientfactory) ·
[`CloneUnwrap`](/api/ui-forms#deepclone) ·
[`codeOf`](/api/ui-values#arrangetext) ·
[`coerceNumericText`](/api/ui-values#exact-numbers) ·
[`collectExportRows`](/api/ui-table) ·
[`ColumnDef`](/api/ui-tables#columndef) ·
[`columnDefaultCondition`](/api/ui-table) ·
[`columnFilterConditions`](/api/ui-table) ·
[`columnFilterKind`](/api/ui-table) ·
[`columnFilterType`](/api/ui-table) ·
[`ColumnFilterType`](/api/ui-table) ·
`ColumnMenuConfig` ([Vue](/api/vue-table), [React](/api/react-table)) ·
[`ColumnReorderPosition`](/api/ui-table) ·
[`ColumnValueKind`](/api/ui-tables#columnvaluekind) ·
[`ColumnWidthEntry`](/api/ui-table) ·
[`ColumnWidthsMap`](/api/ui-table) ·
[`commonShortcuts`](/api/ui-styles#shortcuts) ·
[`compactFieldFilters`](/api/ui-table) ·
[`compareExact`](/api/ui-values#exact-numbers) ·
[`compileFieldFn`](/api/ui-fns#compilefieldfn) ·
[`compileTableFn`](/api/ui-fns#compilefieldfn) ·
[`compileTopFn`](/api/ui-fns#compilefieldfn) ·
[`compileValidatorFn`](/api/ui-fns#compilefieldfn) ·
[`componentClasses`](/api/ui-styles#component-class-maps) ·
[`componentCompanions`](/api/ui-styles#component-class-maps) ·
[`componentPackages`](/api/ui-styles#component-class-maps) ·
[`computeDefaultColumnWidth`](/api/ui-table) ·
[`ConditionEncoder`](/api/ui-table) ·
[`conditionLabel`](/api/ui-table) ·
[`conditionsForType`](/api/ui-table) ·
[`CONFIG_TABS`](/api/react-table#dialog-hooks) (React) ·
[`ConfigSummary`](/api/react-table) (React) ·
[`ConfigTab`](/api/ui-table) ·
[`ConfirmOptions`](/api/react-table) (React) ·
[`ConfirmRequest`](/api/react-table) (React) ·
`consentRule` ([Vue](/api/vue-aooth#consentrule), [React](/api/react-aooth#consentrule)) ·
[`ConsentSegment`](/api/react-aooth#useasconsentarray) (React) ·
[`createAsBaseUnoConfig`](/api/ui-styles#createasbaseunoconfig) ·
[`createAsExtractor`](/api/ui-styles#component-class-maps) ·
`createAsFormDef` ([Vue](/api/vue-form#createasformdef), [React](/api/react-form#createasformdef)) ·
[`createAsHttpOutlet`](/api/moost-wf#createashttpoutlet) ·
[`createAsNestedSectionsStore`](/api/react-form#useasnestedsections) (React) ·
[`createColumnValueEncoder`](/api/ui-table) ·
`createDefaultCellTypes` ([Vue](/api/vue-table), [React](/api/react-table)) ·
[`createDefaultControls`](/api/vue-table) (Vue) ·
`createDefaultTypes` ([Vue](/api/vue-form#createdefaulttypes), [React](/api/react-form#createdefaulttypes)) ·
[`createDistinctPager`](/api/ui-value-help#createdistinctpager) ·
[`createFieldValidator`](/api/ui-forms#createfieldvalidator) ·
[`createFormData`](/api/ui-forms#createformdata) ·
[`createFormDef`](/api/ui-forms#createformdef) ·
[`CreateFormDefOptions`](/api/ui-forms) ·
[`createFormValueResolver`](/api/ui-forms#createformvalueresolver) ·
[`createIconsLoader`](/api/ui-styles#createiconsloader) ·
[`createStaticTableState`](/api/vue-table) (Vue) ·
[`CreateStaticTableStateOptions`](/api/vue-table) (Vue) ·
[`createTableDef`](/api/ui-tables#createtabledef) ·
[`createTableState`](/api/vue-table) (Vue) ·
[`csvCell`](/api/ui-table) ·
[`CsvOptions`](/api/ui-table) ·
[`CurrencyDisplay`](/api/ui-values#decimal-parts) ·
[`cx`](/api/react-form) (React)

### D

[`DateShortcut`](/api/ui-table) ·
[`dateShortcuts`](/api/ui-table) ·
[`DateValue`](/api/ui-values#todate) ·
[`DB_AMOUNT_CURRENCY`](/api/ui#annotation-key-constants) ·
[`DB_AMOUNT_CURRENCY_REF`](/api/ui#annotation-key-constants) ·
[`DB_COLUMN_PRECISION`](/api/ui#annotation-key-constants) ·
[`DB_HTTP_PATH`](/api/ui#annotation-key-constants) ·
[`DB_REL_FK`](/api/ui#annotation-key-constants) ·
[`DB_UNIT`](/api/ui#annotation-key-constants) ·
[`DB_UNIT_REF`](/api/ui#annotation-key-constants) ·
[`DB_WRITE_ONLY`](/api/ui#annotation-key-constants) ·
[`debounce`](/api/ui-table) ·
[`DecimalParts`](/api/ui-values#decimal-parts) ·
[`DecomposedUniqueryFilter`](/api/ui-table) ·
[`decomposeUniqueryFilter`](/api/ui-table) ·
[`DecomposeUniqueryFilterOptions`](/api/ui-table) ·
[`deepClone`](/api/ui-forms#deepclone) ·
[`deepEqual`](/api/ui-forms#deepequal) ·
[`DEFAULT_BOOLEAN_LABELS`](/api/ui-forms#extractliteraloptions) ·
[`DEFAULT_COL_SPAN`](/api/ui#grid-layout) ·
[`DEFAULT_EXPORT_PAGE_SIZE`](/api/ui-table) ·
[`DEFAULT_ROW_HEIGHT_PX`](/api/ui-table) ·
[`DEFAULT_ROW_SPAN`](/api/ui#grid-layout) ·
[`defaultAsIconAliases`](/api/ui-styles) ·
[`defaultAsVunorOptions`](/api/ui-styles#defaultasvunoroptions) ·
[`defaultCondition`](/api/ui-table) ·
[`defineCells`](/api/react-table) (React) ·
[`defineShortcuts`](/api/ui-styles#defineshortcuts) ·
[`derivePresetAspects`](/api/ui-table) ·
[`deserializeDraft`](/api/ui-table#presets-local-draft) ·
[`deserializeServedType`](/api/ui-values#deserializeservedtype) ·
[`detectUnionVariant`](/api/ui-forms#detectunionvariant) ·
[`DEV`](/api/ui-table) ·
[`DisplayColumnDef`](/api/ui-table) ·
[`displayValue`](/api/ui-values#displayvalue) ·
[`DisplayValueOptions`](/api/ui-values) ·
[`DistinctPager`](/api/ui-value-help#createdistinctpager) ·
[`DistinctPagerOptions`](/api/ui-value-help) ·
`downloadExport` ([Vue](/api/vue-table), [React](/api/react-table)) ·
[`DRAFT_PERSISTED_ASPECTS`](/api/ui-table#presets-local-draft) ·
[`draftMatchesPreset`](/api/ui-table#presets-local-draft) ·
[`DraftPersistedAspect`](/api/ui-table#presets-local-draft) ·
[`DroppedFields`](/api/ui-table) ·
`DroppedFieldsReport` ([Vue](/api/vue-table), [React](/api/react-table))

### E

[`emptiedValue`](/api/ui-forms#emptiedvalue) ·
[`enforceScale`](/api/ui-values#decimal-parts) ·
[`escapeRegex`](/api/ui-table) ·
`evaluatePasswordPolicies` ([Vue](/api/vue-aooth#evaluatepasswordpolicies), [React](/api/react-aooth#evaluatepasswordpolicies)) ·
[`EXPECT_ARRAY_UNIQUE_ITEMS`](/api/ui#annotation-key-constants) ·
[`EXPECT_MAX_LENGTH`](/api/ui#annotation-key-constants) ·
[`ExportAbortError`](/api/ui-table) ·
[`ExportCellFormatter`](/api/react-table) (React) ·
[`ExportPageFetcher`](/api/ui-table) ·
[`ExportProgress`](/api/react-table) (React) ·
`ExportResult` ([Vue](/api/vue-table), [React](/api/react-table)) ·
[`ExportResultBase`](/api/react-table) (React) ·
`ExportRowsOptions` ([Vue](/api/vue-table), [React](/api/react-table)) ·
[`ExportScalar`](/api/ui-table) ·
`extractIdentifier` ([Vue](/api/vue-table), [React](/api/react-table)) ·
[`extractLiteralOptions`](/api/ui-forms#extractliteraloptions) ·
[`extractMeasurement`](/api/ui-values#extractmeasurement) ·
[`extractPassContext`](/api/moost-wf#extractpasscontext) ·
[`extractValueHelp`](/api/ui-value-help#extractvaluehelp)

### F

[`FetchPlan`](/api/ui-table) ·
[`FetchPlanMode`](/api/ui-table) ·
[`FieldFilters`](/api/ui-table) ·
[`FieldMeta`](/api/ui-tables#metaresponse) ·
`fieldOf` ([React](/api/react-form#fieldof), [ui](/api/ui-forms#fieldof)) ·
`FieldPathOf` ([React](/api/react-form#re-exports), [ui](/api/ui-forms#fieldof)) ·
[`fieldsAlongPath`](/api/ui-forms#fieldsalongpath) ·
[`fieldText`](/api/ui-values#usertext) ·
`FieldValueAt` ([React](/api/react-form#re-exports), [ui](/api/ui-forms#fieldof)) ·
[`filledFilterCount`](/api/ui-table) ·
[`FilterableColumn`](/api/ui-table) ·
[`FilterChip`](/api/react-table) (React) ·
[`FilterCondition`](/api/ui-table) ·
[`FilterConditionType`](/api/ui-table) ·
[`FilterDialogChip`](/api/react-table) (React) ·
[`FilterDialogTab`](/api/react-table) (React) ·
[`filterExprKey`](/api/ui-table) ·
[`filtersToUniqueryFilter`](/api/ui-table) ·
[`filterTokenLabel`](/api/ui-table) ·
[`finishWf`](/api/moost-wf#finishwf) ·
[`FinishWfOpts`](/api/moost-wf#finishwf) ·
[`focusFirstAfter`](/api/vue-form-controls#useasfocusfirstafter) (Vue) ·
`focusFirstField` ([Vue](/api/vue-form-controls#focus), [React](/api/react-form-controls#focus)) ·
`focusNewFocusableAfter` ([Vue](/api/vue-form-controls#useasfocusfirstafter), [React](/api/react-form-controls#focus)) ·
[`focusQuietly`](/api/react-form-controls#focus) (React) ·
[`FORM_ERROR_KEY`](/api/ui-forms#errors) ·
[`FormActionInfo`](/api/ui-forms#getdeclaredformactions) ·
[`FormArrayFieldDef`](/api/ui-forms#formfielddef) ·
[`formatCellItems`](/api/ui-table) ·
`formatCellText` ([Vue](/api/vue-table), [ui-table](/api/ui-table)) ·
[`formatColumnCondition`](/api/ui-table) ·
[`formatColumnValue`](/api/ui-table) ·
[`formatDecimalForDisplay`](/api/ui-values#formatdecimalfordisplay) ·
[`FormatDecimalOptions`](/api/ui-values) ·
[`formatFilterCondition`](/api/ui-table) ·
[`formatFilterExpr`](/api/ui-table) ·
[`formatIndexedLabelParts`](/api/ui-forms#formatindexedlabelparts) ·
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
[`fromWireSnapshot`](/api/ui-table)

### G

[`gateOwns`](/api/ui-table) ·
`getAsServedTexts` ([Vue](/api/vue-form#getasservedtexts), [React](/api/react-form#aslocaleprovider)) ·
[`getByPath`](/api/ui#getbypath) ·
`getCellValue` ([Vue](/api/vue-table), [ui-table](/api/ui-table)) ·
[`getColumn`](/api/ui-tables#getcolumn) ·
`getColumnWidth` ([Vue](/api/vue-table), [React](/api/react-table)) ·
[`getComponentClasses`](/api/ui-styles#component-class-maps) ·
[`getCurrencyDecimals`](/api/ui-values#decimal-parts) ·
[`getCurrencyDisplayParts`](/api/ui-values#decimal-parts) ·
[`getDecimalSeparator`](/api/ui-values#decimal-parts) ·
[`getDeclaredFormAction`](/api/ui-forms#getdeclaredformactions) ·
[`getDeclaredFormActions`](/api/ui-forms#getdeclaredformactions) ·
[`getDefaultClientFactory`](/api/ui-clients#getdefaultclientfactory) ·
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
[`goToTab`](/api/react-table#dialog-hooks) (React) ·
[`GridSpanArgs`](/api/ui#grid-layout) ·
[`GridSpec`](/api/ui#grid-layout) ·
[`groupInteger`](/api/ui-values#decimal-parts)

### H

[`handleAsOutletRequest`](/api/moost-wf#handleasoutletrequest-opts-deps) ·
[`hasFieldMeta`](/api/ui#getfieldmeta) ·
[`hasSecondValue`](/api/ui-table) ·
[`helperAliases`](/api/ui-styles#component-class-maps)

### I

[`IconsLoaderLogger`](/api/ui-styles) ·
[`IconsLoaderOptions`](/api/ui-styles) ·
`identifierFieldsOf` ([Vue](/api/vue-table), [React](/api/react-table)) ·
[`ignoreHeldEnter`](/api/react-form-controls#focus) (React) ·
[`injectPresetsApp`](/api/vue-table) (Vue) ·
[`installDynamicResolver`](/api/ui-fns#installdynamicresolver) ·
[`invalidatePresetsCache`](/api/ui-table) ·
[`invalidateValueHelpCache`](/api/ui-value-help#invalidatevaluehelpcache) ·
[`InvokeOpts`](/api/vue-table) (Vue) ·
[`isArrayField`](/api/ui#type-guards) ·
[`isColumnFilterable`](/api/ui-table) ·
[`isComposing`](/api/react-form-controls#helpers-for-controls) (React) ·
[`isDirtyAgainst`](/api/ui-table#presets-dirty-detection) ·
[`isEmptyDraft`](/api/ui-table#presets-local-draft) ·
[`isFieldDisabled`](/api/ui#isfieldhidden) ·
[`isFieldHidden`](/api/ui#isfieldhidden) ·
[`isFieldReadonly`](/api/ui#isfieldhidden) ·
[`isFieldRequired`](/api/ui-forms#isfieldrequired) ·
[`isFilled`](/api/ui-table) ·
[`isNumericText`](/api/ui-values#exact-numbers) ·
[`isObjectField`](/api/ui#type-guards) ·
[`isPathDirty`](/api/ui-forms#ispathdirty) ·
[`isPresetsCacheActive`](/api/ui-table) ·
[`isPureLiteralUnion`](/api/ui-forms#extractliteraloptions) ·
[`isQuietFocus`](/api/react-form-controls#focus) (React) ·
[`isSimpleEq`](/api/ui-table) ·
[`isSystemPresetId`](/api/ui-table#presets-id-helpers) ·
[`isTemporalValue`](/api/ui-table) ·
[`isTupleField`](/api/ui#type-guards) ·
[`isUnavailableError`](/api/ui-table) ·
[`isUnionField`](/api/ui#type-guards) ·
[`isWfFinished`](/api/moost-wf#iswffinished)

### J

[`joinDecimalString`](/api/ui-values#decimal-parts) ·
[`joinPath`](/api/ui#joinpath)

### K

[`keptPaths`](/api/ui-forms#keptpaths) ·
[`keyInTags`](/api/ui-forms#list-keys) ·
[`KnownFields`](/api/ui-table)

### L

[`listsDictionary`](/api/ui-value-help#listsdictionary) ·
[`loadPresetCapabilities`](/api/ui-table) ·
[`loadPresetRows`](/api/ui-table) ·
[`loadValueHelpTexts`](/api/ui-value-help#loadvaluehelptexts) ·
`LocalRowAction` ([Vue](/api/vue-table), [React](/api/react-table))

### M

[`MainActionRequest`](/api/vue-table) (Vue) ·
[`markServedType`](/api/ui-values#deserializeservedtype) ·
[`matchingOptions`](/api/ui-forms#list-keys) ·
[`MAX_DEFAULT_COLUMN_WIDTH_PX`](/api/ui-table) ·
[`Measurement`](/api/ui-values#extractmeasurement) ·
[`MeasurementInfo`](/api/ui-values#extractmeasurement) ·
[`mergeDisplayColumns`](/api/ui-table) ·
[`mergeErrorMaps`](/api/ui-forms#errors) ·
[`mergeFilters`](/api/ui-table) ·
[`MergeResult`](/api/ui-table) ·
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
[`moveInList`](/api/ui-forms#list-keys)

### N

[`navigateHrefFor`](/api/ui-tables#navigatehreffor) ·
`NavKeyOptions` ([Vue](/api/vue-table), [React](/api/react-table)) ·
[`normaliseSystemPresetId`](/api/ui-table#presets-id-helpers) ·
[`normalizeLoadedEmpty`](/api/ui-forms#normalizeloadedempty) ·
[`NULL_OPS`](/api/ui-table) ·
[`NUMERIC_VALUE_KINDS`](/api/ui-tables#columnvaluekind)

### O

[`omitDerivedFields`](/api/ui-forms#formpayload) ·
[`omitPaths`](/api/ui-forms#errors) ·
[`omitSkippedNavFields`](/api/ui-forms#formpayload) ·
[`onMetaCacheReset`](/api/ui-clients#resetmetacache) ·
[`onValueHelpTexts`](/api/ui-value-help#onvaluehelptexts) ·
[`optionLabel`](/api/ui-forms#resolveoptions) ·
[`optionValue`](/api/ui-forms#resolveoptions) ·
[`optKey`](/api/ui-forms#resolveoptions) ·
[`optLabel`](/api/ui-forms#resolveoptions) ·
[`OrderableItem`](/api/react-table) (React)

### P

[`PageAlignedBlock`](/api/ui-table) ·
[`pageAlignedBlocksFor`](/api/ui-table) ·
[`PaginationControl`](/api/ui-tables#tablequerystate) ·
[`parseColSpan`](/api/ui#grid-layout) ·
[`parseColumnFilterInput`](/api/ui-table) ·
[`parseDecimalInput`](/api/ui-values#parsedecimalinput) ·
[`parseFilterInput`](/api/ui-table) ·
[`parseRowSpan`](/api/ui#grid-layout) ·
[`parseSearch`](/api/ui-table) ·
[`parseStaticOptions`](/api/ui-forms#resolveoptions) ·
[`pickedConditions`](/api/ui-table) ·
[`pickedValues`](/api/ui-table) ·
[`planFetch`](/api/ui-table) ·
[`PlanFetchArgs`](/api/ui-table) ·
[`PRESET_ASPECTS`](/api/ui-table) ·
[`PresetAspect`](/api/ui-table) ·
[`PresetCapabilities`](/api/ui-table#presets-application-types) ·
[`PresetColumnWidthEntry`](/api/ui-table) ·
[`PresetData`](/api/ui-table#presets-application-types) ·
[`PresetDraft`](/api/ui-table#presets-local-draft) ·
[`PresetFilterOpEntry`](/api/ui-table) ·
[`PresetLimitReachedBody`](/api/ui-table#presets-application-types) ·
[`PresetManagerRow`](/api/react-table) (React) ·
[`PresetManagerSection`](/api/react-table) (React) ·
[`PresetPickerItem`](/api/react-table) (React) ·
[`PresetPickerSection`](/api/react-table) (React) ·
[`PresetRowKind`](/api/react-table) (React) ·
[`PresetRows`](/api/ui-table) ·
[`presetsCacheKey`](/api/ui-table) ·
[`PresetsCacheListener`](/api/ui-table) ·
[`PresetsClient`](/api/ui-table) ·
[`PresetsClientConfig`](/api/ui-table) ·
[`PresetsHttpError`](/api/ui-table) ·
[`PresetsListResult`](/api/ui-table) ·
[`PresetSnapshot`](/api/ui-table) ·
[`PresetSnapshotWire`](/api/ui-table) ·
[`PresetSorterEntry`](/api/ui-table) ·
[`PresetsSaveAsOptions`](/api/ui-table) ·
[`PresetsSaveResult`](/api/ui-table) ·
[`pressKeepingFocus`](/api/react-form-controls#focus) (React) ·
[`Props`](/api/vue-form#asform) (Vue) ·
[`provideAsLocale`](/api/vue-form#useaslocale-provideaslocale-getter) (Vue) ·
[`provideAsNestedLevel`](/api/vue-form#provideasnestedlevel-levels) (Vue) ·
[`provideAsNestedSectionsStore`](/api/vue-form#useasnestedsections) (Vue) ·
[`provideAsServedTexts`](/api/vue-form#getasservedtexts) (Vue) ·
[`provideCellLocale`](/api/vue-table) (Vue) ·
[`provideTableContext`](/api/vue-table) (Vue) ·
[`prunePresetSnapshot`](/api/ui-table) ·
[`pruneResidualFilters`](/api/ui-table) ·
[`publishPresetsWrite`](/api/ui-table)

### Q

`QUERY_TARGET_UNSUPPORTED_REASON` ([Vue](/api/vue-table), [React](/api/react-table)) ·
[`QueryErrorKind`](/api/vue-table) (Vue) ·
[`QueryFn`](/api/react-table) (React) ·
[`QueryOptions`](/api/react-table) (React) ·
`QuerySelection` ([Vue](/api/vue-table), [React](/api/react-table)) ·
`queryTargetGate` ([Vue](/api/vue-table), [React](/api/react-table))

### R

[`ReactiveTableState`](/api/vue-table) (Vue) ·
`RebaseOntoResult` ([Vue](/api/vue-form#useasformpatch), [React](/api/react-form#asformhandle)) ·
[`reconcileColumnWidthDefaults`](/api/ui-table) ·
[`RelationInfo`](/api/ui-tables#metaresponse) ·
`rememberFocus` ([Vue](/api/vue-form-controls#focus), [React](/api/react-form-controls#focus)) ·
[`removeRowKeepingFocus`](/api/react-form-controls#focus) (React) ·
[`reorderColumnNames`](/api/ui-table) ·
[`replacementOf`](/api/react-form-controls#focus) (React) ·
[`RESERVED_ID_PREFIXES`](/api/ui-table#presets-id-helpers) ·
`resetDefaultClientFactory` ([React](/api/react-table#setdefaultclientfactory), [ui](/api/ui-clients#getdefaultclientfactory)) ·
[`resetMetaCache`](/api/ui-clients#resetmetacache) ·
[`resolveAspectGate`](/api/ui-table) ·
[`resolveAttrs`](/api/ui#resolveattrs) ·
[`resolveCellComponent`](/api/vue-table) (Vue) ·
[`resolveComponent`](/api/ui#resolvecomponent) ·
[`ResolvedRowActions`](/api/vue-table) (Vue) ·
[`ResolvedToolbar`](/api/react-table) (React) ·
[`ResolvedValueHelp`](/api/ui-value-help#resolvevaluehelp) ·
[`resolveExportValue`](/api/ui-table) ·
[`resolveFieldProp`](/api/ui#resolvefieldprop) ·
[`resolveFormProp`](/api/ui#resolvefieldprop) ·
[`resolveGridSpec`](/api/ui#grid-layout) ·
[`resolveMeasurement`](/api/ui-values#extractmeasurement) ·
[`resolveOptionalMode`](/api/ui-forms#resolveoptionalmode) ·
[`resolveOptions`](/api/ui-forms#resolveoptions) ·
[`resolveRowActions`](/api/vue-table) (Vue) ·
[`resolveSingularLabel`](/api/ui-forms#resolvesingularlabel) ·
[`resolveSystemPresets`](/api/ui-table#presets-system-presets) ·
[`resolveValueHelp`](/api/ui-value-help#resolvevaluehelp) ·
[`restoreDroppedEntries`](/api/ui-table) ·
[`retainMetaEntry`](/api/ui-clients#retainmetaentry) ·
`ROW_ACTIONS_PATH` ([Vue](/api/vue-table), [React](/api/react-table)) ·
`ROW_ACTIONS_TYPE` ([Vue](/api/vue-table), [React](/api/react-table)) ·
`RowActionsConfig` ([Vue](/api/vue-table), [React](/api/react-table)) ·
[`RowActionsView`](/api/react-table) (React) ·
[`RowAttrsHook`](/api/vue-table) (Vue) ·
[`RowClassHook`](/api/vue-table) (Vue) ·
`RowDeleteOpt` ([Vue](/api/vue-table), [React](/api/react-table)) ·
[`RowFocusTargets`](/api/react-form-controls#focus) (React) ·
`RowHookContext` ([Vue](/api/vue-table), [React](/api/react-table)) ·
`RowSelectableHook` ([Vue](/api/vue-table), [React](/api/react-table)) ·
`RowSelectableVerdict` ([Vue](/api/vue-table), [React](/api/react-table)) ·
[`rowsToPks`](/api/ui-table)

### S

[`sameColumnSet`](/api/ui-table) ·
[`SearchIndexInfo`](/api/ui-tables#metaresponse) ·
`SelectAllState` ([Vue](/api/vue-table), [React](/api/react-table)) ·
[`SelectionMode`](/api/ui-table) ·
[`SelectionPersistence`](/api/vue-table) (Vue) ·
[`SelectionQuery`](/api/ui-table) ·
[`selectionQueryOf`](/api/ui-table) ·
`SelectionResetEvent` ([Vue](/api/vue-table), [React](/api/react-table)) ·
[`selectionSignature`](/api/ui-table) ·
[`SelectOn`](/api/vue-table) (Vue) ·
`selectOnFocus` ([Vue](/api/vue-form-controls#selectonfocus), [React](/api/react-form-controls#focus)) ·
[`serializeDraft`](/api/ui-table#presets-local-draft) ·
[`serializeFormSchema`](/api/moost-wf#serializeformschema) ·
[`SerializeFormSchemaOpts`](/api/moost-wf#serializeformschema) ·
[`setByPath`](/api/ui#getbypath) ·
`setDefaultClientFactory` ([React](/api/react-table#setdefaultclientfactory), [ui](/api/ui-clients#setdefaultclientfactory)) ·
[`setDefaultOptionalMode`](/api/ui-forms#setdefaultoptionalmode) ·
[`setDefaultValidatorPlugins`](/api/ui-forms#setdefaultvalidatorplugins) ·
[`setMetaCacheIdentity`](/api/ui-clients#setmetacacheidentity) ·
[`setMetaCacheMaxEntries`](/api/ui-clients#retainmetaentry) ·
[`setPresetsCacheMaxAge`](/api/ui-table) ·
[`setsEqual`](/api/ui-table) ·
[`setUiLocale`](/api/ui-values#setuilocale) ·
[`setValueHelpCacheTtl`](/api/ui-value-help#invalidatevaluehelpcache) ·
[`sharedPresetsClient`](/api/ui-table) ·
[`SortControl`](/api/ui-tables#tablequerystate) ·
[`sortersEqual`](/api/ui-table) ·
[`sortRowsLocally`](/api/ui-table) ·
[`splitDecimalString`](/api/ui-values#decimal-parts) ·
[`stableStringify`](/api/ui-table#presets-dirty-detection) ·
[`STANDARD_PRESET_ID`](/api/ui-table#presets-id-helpers) ·
[`stateToUrlQueryRecord`](/api/ui-table) ·
[`stateToUrlQueryString`](/api/ui-table) ·
[`StorageLike`](/api/vue-table) (Vue) ·
[`stringifySearch`](/api/ui-table) ·
[`styleOf`](/api/react-form) (React) ·
[`subscribePresetsCache`](/api/ui-table) ·
[`SYSTEM_PRESET_PREFIX`](/api/ui-table#presets-id-helpers) ·
[`SystemPreset`](/api/ui-table#presets-system-presets) ·
[`SystemPresetInput`](/api/ui-table#presets-system-presets)

### T

[`TableActionsModel`](/api/ui-tables#tableactionsmodel) ·
[`TableActionsState`](/api/vue-table) (Vue) ·
[`TableContext`](/api/vue-table) (Vue) ·
[`TableDef`](/api/ui-tables#tabledef) ·
[`TableFilterModel`](/api/vue-table) (Vue) ·
[`TableNavBridge`](/api/vue-table) (Vue) ·
[`TableQueryState`](/api/ui-tables#tablequerystate) ·
`TableSelection` ([Vue](/api/vue-table), [React](/api/react-table)) ·
[`tableShortcuts`](/api/ui-styles#shortcuts) ·
[`TableStateData`](/api/ui-table) ·
[`TableStateMethods`](/api/ui-table) ·
[`TableUrlQueryRoute`](/api/vue-table) (Vue) ·
[`TableUrlQueryRouter`](/api/vue-table) (Vue) ·
[`TableValuePickers`](/api/vue-table) (Vue) ·
[`TagsKey`](/api/ui-forms#list-keys) ·
[`TAsBaseComponentProps`](/api/vue-form#tascomponentprops-v) (Vue) ·
[`TAsCellTypeComponents`](/api/vue-table) (Vue) ·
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
[`TAsTableControls`](/api/vue-table) (Vue) ·
[`TAsTypeComponents`](/api/vue-form#tastypecomponents) (Vue) ·
[`TAsUnionContext`](/api/vue-form#useasunionvariant) (Vue) ·
[`TComputed`](/api/ui-fns#ttablefnscope) ·
[`TCrudOp`](/api/ui-tables#metaresponse) ·
[`TCrudPermissions`](/api/ui-tables#metaresponse) ·
[`TDbActionInfo`](/api/ui-tables#metaresponse) ·
[`TDbActionIntent`](/api/ui-tables#metaresponse) ·
[`TDbActionLevel`](/api/ui-tables#metaresponse) ·
[`TDbActionProcessor`](/api/ui-tables#metaresponse) ·
[`TemporalOptions`](/api/ui-table) ·
[`TemporalShortcut`](/api/ui-table) ·
[`temporalShortcuts`](/api/ui-table) ·
[`TFieldEvaluated`](/api/ui-fns#tfieldevaluated) ·
[`TFieldValidatorOptions`](/api/ui-forms) ·
[`TFnScope`](/api/ui-fns#tfnscope) ·
`TFormAction` ([React](/api/react-form#re-exports), [ui](/api/ui-forms#getdeclaredformactions)) ·
[`TFormEntryOptions`](/api/ui-forms#resolveoptions) ·
`TFormRule` ([Vue](/api/vue-form), [React](/api/react-form)) ·
[`TFormValidatorCallOptions`](/api/ui-forms) ·
[`TFormValueResolver`](/api/ui-forms#createformvalueresolver) ·
[`TModelRoute`](/api/ui-tables#buildmodelroutes) ·
[`toCsv`](/api/ui-table) ·
[`toDate`](/api/ui-values#todate) ·
[`togglePk`](/api/ui-table) ·
[`TOptionalMode`](/api/ui-forms#setdefaultoptionalmode) ·
[`toUnoShortcut`](/api/ui-styles#defineshortcuts) ·
[`toWireSnapshot`](/api/ui-table) ·
[`TResolveOptions`](/api/ui) ·
[`trimSelection`](/api/ui-table) ·
[`TTableActionInfo`](/api/react-table) (React) ·
[`TTableFnScope`](/api/ui-fns#ttablefnscope) ·
[`TValidatorContext`](/api/ui-fns#tvalidatorcontext) ·
[`TVueTableActionInfo`](/api/vue-table) (Vue) ·
[`TVunorShortcut`](/api/ui-styles#defineshortcuts) ·
[`TypedClientFactory`](/api/ui-clients#getdefaultclientfactory)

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
[`UI_TABLE_SELECT_WITH`](/api/ui#annotation-key-constants) ·
[`UI_TABLE_STYLES`](/api/ui#annotation-key-constants) ·
[`UI_TABLE_TYPE`](/api/ui#annotation-key-constants) ·
[`UI_TABLE_WIDTH`](/api/ui#annotation-key-constants) ·
[`UI_TYPE`](/api/ui#annotation-key-constants) ·
[`UI_VALUE_LABEL`](/api/ui#annotation-key-constants) ·
[`uiFnsValidatorPlugin`](/api/ui-fns#uifnsvalidatorplugin) ·
[`UiT`](/api/ui-values#setuilocale) ·
[`UiTextParams`](/api/ui-values#setuilocale) ·
[`UiTranslate`](/api/ui-values#setuilocale) ·
[`unescapeRegex`](/api/ui-table) ·
[`uniqueryFilterToFieldFilters`](/api/ui-table) ·
[`UnknownFilter`](/api/ui-table) ·
[`UnsupportedFilter`](/api/ui-table) ·
[`UnsupportedFilterReason`](/api/ui-table) ·
[`URL_SNAPSHOT_KEY`](/api/ui-table) ·
[`urlQueryConsumesKey`](/api/ui-table) ·
[`UrlQueryDefaults`](/api/ui-table) ·
[`UrlQueryParseOptions`](/api/ui-table) ·
[`UrlQueryRecord`](/api/ui-table) ·
[`UrlQueryRecordInput`](/api/ui-table) ·
[`UrlQueryRecordOptions`](/api/ui-table) ·
[`urlQueryRecordToString`](/api/ui-table) ·
[`UrlQueryStateLike`](/api/ui-table) ·
[`UrlQueryStateSnapshot`](/api/ui-table) ·
[`urlQueryStringToState`](/api/ui-table) ·
[`UrlQuerySync`](/api/ui-table) ·
`useAppPrefs` ([Vue](/api/vue-table), [React](/api/react-table)) ·
[`UseAppPrefsOptions`](/api/vue-table) (Vue) ·
[`UseAppPrefsReturn`](/api/vue-table) (Vue) ·
[`useAsActionForm`](/api/react-table#dialog-hooks) (React) ·
[`useAsActionItem`](/api/react-table) (React) ·
[`useAsActionsToolbar`](/api/react-table) (React) ·
[`UseAsActionsToolbarReturn`](/api/react-table) (React) ·
`useAsArray` ([Vue](/api/vue-form#useasarray), [React](/api/react-form#useasarray)) ·
[`UseAsArrayOptions`](/api/react-form) (React) ·
`UseAsArrayReturn` ([Vue](/api/vue-form#useasarray), [React](/api/react-form#useasarray)) ·
`useAsBusyFocus` ([Vue](/api/vue-form-controls#useasbusyfocus-root-busy), [React](/api/react-form-controls#focus)) ·
[`useAsCellComponents`](/api/react-table) (React) ·
[`useAsChipRow`](/api/react-table#dialog-hooks) (React) ·
[`useAsColumnMenu`](/api/react-table) (React) ·
[`useAsColumnStyles`](/api/react-table) (React) ·
[`useAsConfigDialog`](/api/react-table#dialog-hooks) (React) ·
[`useAsConfirm`](/api/react-table#dialog-hooks) (React) ·
[`useAsConsentArray`](/api/react-aooth#useasconsentarray) (React) ·
[`UseAsConsentArrayReturn`](/api/react-aooth#useasconsentarray) (React) ·
[`useAsControls`](/api/react-table) (React) ·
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
[`useAsDragScroll`](/api/react-table) (React) ·
`useAsDropdown` ([Vue](/api/vue-form-controls#useasdropdown), [React](/api/react-form-controls#helpers-for-controls)) ·
[`UseAsDropdownOptions`](/api/react-form-controls#helpers-for-controls) (React) ·
[`UseAsDropdownReturn`](/api/react-form-controls#helpers-for-controls) (React) ·
[`useAsDualInput`](/api/vue-form-controls#useasdualinput) (Vue) ·
[`UseAsDualInputOptions`](/api/vue-form-controls) (Vue) ·
[`UseAsDualInputReturn`](/api/vue-form-controls#useasdualinput) (Vue) ·
`useAsErrorDismiss` ([Vue](/api/vue-form#composables-custom-container-renderers), [React](/api/react-form)) ·
`useAsField` ([Vue](/api/vue-form#useasfield-opts), [React](/api/react-form#useasfield)) ·
`UseAsFieldOptions` ([Vue](/api/vue-form), [React](/api/react-form)) ·
`UseAsFieldReturn` ([Vue](/api/vue-form#useasfield-opts), [React](/api/react-form#useasfield)) ·
`useAsFieldScope` ([Vue](/api/vue-form#useasfieldscope), [React](/api/react-form#useasfieldscope)) ·
`UseAsFieldScopeReturn` ([Vue](/api/vue-form#useasfieldscope), [React](/api/react-form#useasfieldscope)) ·
[`useAsFieldShell`](/api/react-form#useasfieldshell-props) (React) ·
[`UseAsFieldShellReturn`](/api/react-form#useasfieldshell-props) (React) ·
[`useAsFilterBar`](/api/react-table) (React) ·
[`useAsFilterDialog`](/api/react-table) (React) ·
[`useAsFilterField`](/api/react-table) (React) ·
[`useAsFilterInput`](/api/react-table) (React) ·
[`useAsFilterValues`](/api/react-table) (React) ·
`useAsFocusFirstAfter` ([Vue](/api/vue-form-controls#useasfocusfirstafter), [React](/api/react-form-controls#focus)) ·
[`UseAsFocusFirstAfterReturn`](/api/react-form-controls#focus) (React) ·
[`useAsFocusReturn`](/api/react-form-controls#focus) (React) ·
`useAsForm` ([Vue](/api/vue-form#useasform-options), [React](/api/react-form#useasform-options)) ·
[`useAsFormContext`](/api/react-form#useasformcontext) (React) ·
[`useAsFormDef`](/api/react-form#useasformdef) (React) ·
[`UseAsFormDefOptions`](/api/react-form) (React) ·
`UseAsFormOptions` ([Vue](/api/vue-form), [React](/api/react-form)) ·
[`useAsFormPatch`](/api/vue-form#useasformpatch) (Vue) ·
[`UseAsFormReturn`](/api/vue-form#useasformreturn) (Vue) ·
[`useAsFormState`](/api/react-form#useasformstate-select-form) (React) ·
[`useAsGroupUse`](/api/react-form-controls#helpers-for-controls) (React) ·
[`UseAsGroupUseReturn`](/api/react-form-controls#helpers-for-controls) (React) ·
[`useAsHeaderLabel`](/api/react-table) (React) ·
`useAsLevel` ([Vue](/api/vue-form#composables-custom-container-renderers), [React](/api/react-form)) ·
`useAsLocale` ([Vue](/api/vue-form#useaslocale-provideaslocale-getter), [React](/api/react-form#useaslocale)) ·
`UseAsLocaleReturn` ([Vue](/api/vue-form#useaslocale-provideaslocale-getter), [React](/api/react-form#useaslocale)) ·
`useAsModelTexts` ([Vue](/api/vue-form#useasmodeltexts), [React](/api/react-form#useasmodeltexts)) ·
[`useAsNestedSections`](/api/react-form#useasnestedsections) (React) ·
[`UseAsNestedSectionsReturn`](/api/react-form#useasnestedsections) (React) ·
[`useAsNestedSectionsStore`](/api/vue-form#useasnestedsections) (Vue) ·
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
[`useAsOrderableList`](/api/react-table#dialog-hooks) (React) ·
[`useAsOutsidePress`](/api/react-form-controls#helpers-for-controls) (React) ·
`useAsPath` ([Vue](/api/vue-form#composables-custom-container-renderers), [React](/api/react-form)) ·
[`UseAsPathReturn`](/api/vue-form#composables-custom-container-renderers) (Vue) ·
[`useAsPicker`](/api/react-form-controls#useaspicker) (React) ·
[`UseAsPickerOptions`](/api/react-form-controls) (React) ·
[`UseAsPickerReturn`](/api/react-form-controls#useaspicker) (React) ·
[`useAsPresetManager`](/api/react-table) (React) ·
[`useAsPresetPicker`](/api/react-table) (React) ·
[`useAsQrCode`](/api/react-aooth#useasqrcode) (React) ·
[`UseAsQrCodeOptions`](/api/react-aooth#useasqrcode) (React) ·
[`UseAsQrCodeReturn`](/api/react-aooth#useasqrcode) (React) ·
[`useAsRefPicker`](/api/react-form-controls#useasrefpicker) (React) ·
[`UseAsRefPickerOptions`](/api/react-form-controls#useasrefpicker) (React) ·
[`UseAsRefPickerReturn`](/api/react-form-controls#useasrefpicker) (React) ·
[`useAsResidualFilter`](/api/react-table) (React) ·
[`useAsRowActions`](/api/react-table) (React) ·
[`UseAsRowActionsOptions`](/api/react-table) (React) ·
[`useAsRowCells`](/api/react-table) (React) ·
[`useAsSection`](/api/react-form#useassection-options) (React) ·
[`UseAsSectionOptions`](/api/react-form#useassection-options) (React) ·
[`UseAsSectionReturn`](/api/react-form#useassection-options) (React) ·
[`useAsSelectAll`](/api/react-table) (React) ·
[`useAsSelectionBanner`](/api/react-table#useasselectionbanner) (React) ·
[`UseAsSelectionBannerReturn`](/api/react-table#useasselectionbanner) (React) ·
[`useAsSibling`](/api/react-form) (React) ·
[`useAsSorterList`](/api/react-table#dialog-hooks) (React) ·
[`useAsSsoProviders`](/api/react-aooth#useasssoproviders) (React) ·
[`UseAsSsoProvidersReturn`](/api/react-aooth#useasssoproviders) (React) ·
[`useAsTableGrid`](/api/react-table) (React) ·
[`UseAsTableGridOptions`](/api/react-table) (React) ·
[`useAsTableHeader`](/api/react-table) (React) ·
[`useAsTableLayout`](/api/react-table) (React) ·
[`useAsTableMaps`](/api/react-table) (React) ·
[`useAsTableProps`](/api/react-table) (React) ·
[`useAsTableRows`](/api/react-table) (React) ·
[`useAsTableStatus`](/api/react-table) (React) ·
[`useAsTags`](/api/react-form-controls#useastags) (React) ·
[`UseAsTagsOptions`](/api/react-form-controls#useastags) (React) ·
[`UseAsTagsReturn`](/api/react-form-controls#useastags) (React) ·
[`useAsTemporalValue`](/api/react-table) (React) ·
[`useAsTextInput`](/api/react-form-controls#useastextinput) (React) ·
[`UseAsTextInputOptions`](/api/react-form-controls#useastextinput) (React) ·
[`UseAsTextInputReturn`](/api/react-form-controls#useastextinput) (React) ·
`useAsTriStateCheckbox` ([Vue](/api/vue-form-controls#useastristatecheckbox), [React](/api/react-form-controls#useastristatecheckbox)) ·
`UseAsTriStateCheckboxOptions` ([Vue](/api/vue-form-controls#useastristatecheckbox), [React](/api/react-form-controls#useastristatecheckbox)) ·
`UseAsTriStateCheckboxReturn` ([Vue](/api/vue-form-controls#useastristatecheckbox), [React](/api/react-form-controls#useastristatecheckbox)) ·
`useAsTuple` ([Vue](/api/vue-form#useastuple), [React](/api/react-form#useastuple)) ·
[`UseAsTupleOptions`](/api/react-form#useastuple) (React) ·
`UseAsTupleReturn` ([Vue](/api/vue-form#useastuple), [React](/api/react-form#useastuple)) ·
`useAsTypeMap` ([Vue](/api/vue-form#composables-custom-container-renderers), [React](/api/react-form)) ·
`UseAsTypeMapReturn` ([Vue](/api/vue-form#composables-custom-container-renderers), [React](/api/react-form)) ·
`useAsUnion` ([Vue](/api/vue-form#useasunion), [React](/api/react-form#useasunion)) ·
[`UseAsUnionOptions`](/api/react-form#useasunion) (React) ·
`UseAsUnionReturn` ([Vue](/api/vue-form#useasunion), [React](/api/react-form#useasunion)) ·
`useAsUnionVariant` ([Vue](/api/vue-form#useasunionvariant), [React](/api/react-form#useasunionvariant)) ·
[`useAsValueAt`](/api/react-form) (React) ·
[`UseAsValueAtReturn`](/api/react-form) (React) ·
`useAsValueHelp` ([Vue](/api/vue-form-controls#useasvaluehelp), [React](/api/react-form-controls#useasvaluehelp)) ·
`UseAsValueHelpOptions` ([Vue](/api/vue-form-controls), [React](/api/react-form-controls)) ·
`UseAsValueHelpReturn` ([Vue](/api/vue-form-controls#useasvaluehelp), [React](/api/react-form-controls#useasvaluehelp)) ·
[`useAsValueHelpToolbar`](/api/react-table) (React) ·
[`useAsValuePicker`](/api/react-table) (React) ·
`useAsVisibleFields` ([Vue](/api/vue-form#composables-custom-container-renderers), [React](/api/react-form)) ·
[`useAsWindowScrollbar`](/api/react-table) (React) ·
[`useAsWindowTableGrid`](/api/react-table) (React) ·
[`UseAsWindowTableGridOptions`](/api/react-table) (React) ·
[`useAtscriptWf`](/api/moost-wf#useatscriptwf-type-opts) ·
[`UseAtscriptWfOpts`](/api/moost-wf#useatscriptwf-type-opts) ·
[`useCellItems`](/api/react-table) (React) ·
`useCellLocale` ([Vue](/api/vue-table), [React](/api/react-table)) ·
`useCellText` ([Vue](/api/vue-table#tier-2-cells), [React](/api/react-table)) ·
`useConditionFormat` ([Vue](/api/vue-table), [React](/api/react-table)) ·
`useDistinctPicker` ([Vue](/api/vue-table), [React](/api/react-table#usedistinctpicker)) ·
[`useLocalDraft`](/api/vue-table) (Vue) ·
[`UseLocalDraftOptions`](/api/vue-table) (Vue) ·
[`UseLocalDraftReturn`](/api/vue-table) (Vue) ·
`usePresets` ([Vue](/api/vue-table), [React](/api/react-table)) ·
[`UsePresetsOptions`](/api/vue-table) (Vue) ·
[`UsePresetsReturn`](/api/vue-table) (Vue) ·
[`USER_CONF_PREFIX`](/api/ui-table#presets-id-helpers) ·
[`UserConfData`](/api/ui-table#presets-application-types) ·
[`userConfId`](/api/ui-table#presets-id-helpers) ·
[`userText`](/api/ui-values#usertext) ·
[`UserTextT`](/api/ui-values#usertext) ·
`useTable` ([Vue](/api/vue-table), [React](/api/react-table)) ·
`useTableActions` ([Vue](/api/vue-table), [React](/api/react-table)) ·
[`useTableComponent`](/api/vue-table) (Vue) ·
`useTableContext` ([Vue](/api/vue-table), [React](/api/react-table)) ·
[`useTableContextOptional`](/api/vue-table) (Vue) ·
`useTableExport` ([Vue](/api/vue-table), [React](/api/react-table)) ·
`useTableFilter` ([Vue](/api/vue-table), [React](/api/react-table)) ·
[`UseTableFilterReturn`](/api/react-table) (React) ·
`useTableNavBridge` ([Vue](/api/vue-table), [React](/api/react-table)) ·
[`UseTableOptions`](/api/vue-table) (Vue) ·
`useTableRenderer` ([Vue](/api/vue-table), [React](/api/react-table)) ·
[`UseTableRendererOptions`](/api/vue-table) (Vue) ·
`useTableSearch` ([Vue](/api/vue-table), [React](/api/react-table)) ·
[`UseTableSearchReturn`](/api/react-table) (React) ·
[`useTableSelection`](/api/vue-table) (Vue) ·
[`useTableState`](/api/react-table) (React) ·
`useTableUrlQuery` ([Vue](/api/vue-table), [React](/api/react-table#usetableurlquery-adapter-options)) ·
[`UseTableUrlQueryOptions`](/api/vue-table) (Vue) ·
[`useTracked`](/api/react-form#following-the-state) (React) ·
`useValueHelpTable` ([Vue](/api/vue-table), [React](/api/react-table#usevaluehelptable)) ·
[`UseValueHelpTableOptions`](/api/vue-table) (Vue) ·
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

[`walkBackwardAbsorb`](/api/ui-table) ·
[`walkForwardAbsorb`](/api/ui-table) ·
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
[`withStableOrder`](/api/ui-table)

<!-- /generated -->
