---
description: All built-in texts of Atscript UI with their codes and placeholders, for a translation into another language.
outline: 2
---

# UI Text Codes

The built-in texts in English, by code. Translate them with [the function of your app](/guide/i18n) or [on the server](/guide/i18n-server). In code they are [`AS_UI_MESSAGES`](/api/ui-values#as-ui-messages) of `@atscript/ui/messages`.

- **Keep the placeholders** such as `{item}`. In the two questions before a delete, `$1` is the row and `$N` the number of rows.
- **Texts with a number** come in pairs, such as `UI_TABLE_ROWS_ONE` for one row and `UI_TABLE_ROWS` for more. When only the one for more is translated, it is used for one row too.
- **A missing answer** is `UI_OFFLINE_NOT_SENT`, in forms, tables and workflows. Where only `UI_WF_NETWORK_ERROR` is translated, that text is used.
- The messages of the rules (`MIN_LENGTH`) are [codes of Atscript](https://atscript.dev/packages/typescript/validation-reference#error-codes).

<!-- generated -->

## Everywhere

| Code                       | English text                                                        |
| -------------------------- | ------------------------------------------------------------------- |
| `UI_YES`                   | `Yes`                                                               |
| `UI_NO`                    | `No`                                                                |
| `UI_ITEM`                  | `item`                                                              |
| `UI_CANCEL`                | `Cancel`                                                            |
| `UI_APPLY`                 | `Apply`                                                             |
| `UI_SAVE`                  | `Save`                                                              |
| `UI_CLOSE`                 | `Close`                                                             |
| `UI_CONFIRM`               | `Confirm`                                                           |
| `UI_CONFIRMATION`          | `Confirmation`                                                      |
| `UI_REMOVE`                | `Remove`                                                            |
| `UI_CLEAR`                 | `Clear`                                                             |
| `UI_CLEAR_ALL`             | `Clear all`                                                         |
| `UI_CLEAR_SELECTION`       | `Clear selection`                                                   |
| `UI_SELECT_ALL`            | `Select all`                                                        |
| `UI_SELECT_PLACEHOLDER`    | `Select...`                                                         |
| `UI_SEARCH_PLACEHOLDER`    | `Search...`                                                         |
| `UI_RESET`                 | `Reset`                                                             |
| `UI_RETRY`                 | `Retry`                                                             |
| `UI_ERROR`                 | `Error`                                                             |
| `UI_MORE`                  | `+{count} more`                                                     |
| `UI_INVALID_VALUE`         | `Invalid value`                                                     |
| `UI_VALIDATION_FAILED`     | `Validation failed`                                                 |
| `UI_STATUS_GOOD`           | `Good`                                                              |
| `UI_STATUS_WARNING`        | `Warning`                                                           |
| `UI_STATUS_ERROR`          | `Error`                                                             |
| `UI_STATUS_INFO`           | `Information`                                                       |
| `UI_STATUS_NEUTRAL`        | `Neutral`                                                           |
| `UI_OFFLINE_DATA`          | `Offline, data from {time}`                                         |
| `UI_OFFLINE_RETRY`         | `Try now`                                                           |
| `UI_OFFLINE_RETRYING`      | `Trying…`                                                           |
| `UI_OFFLINE_NO_ANSWER`     | `No answer yet`                                                     |
| `UI_OFFLINE_NOT_AVAILABLE` | `Not available offline`                                             |
| `UI_OFFLINE_ACTION`        | `Not possible offline`                                              |
| `UI_OFFLINE_NOT_SENT`      | `The server did not answer. Check your connection, then try again.` |
| `UI_SERVER_BUSY`           | `The server is busy, waiting…`                                      |

## Forms

| Code                         | English text                                    |
| ---------------------------- | ----------------------------------------------- |
| `UI_FORM_SUBMIT`             | `Submit`                                        |
| `UI_FORM_DISMISS`            | `Dismiss`                                       |
| `UI_FORM_MODIFIED`           | `Modified`                                      |
| `UI_FORM_WRONG_VALUE`        | `Wrong value`                                   |
| `UI_FORM_ADD`                | `Add {item}`                                    |
| `UI_FORM_ITEMS_COUNT_ONE`    | `{count} item`                                  |
| `UI_FORM_ITEMS_COUNT`        | `{count} items`                                 |
| `UI_FORM_ERRORS_INSIDE_ONE`  | `{count} error inside`                          |
| `UI_FORM_ERRORS_INSIDE`      | `{count} errors inside`                         |
| `UI_FORM_NOT_SET`            | `Not set`                                       |
| `UI_FORM_CLICK_TO_EDIT`      | `Click to edit`                                 |
| `UI_FORM_UNSET`              | `Unset`                                         |
| `UI_FORM_UNSET_VALUE`        | `Unset value`                                   |
| `UI_FORM_UNSET_FIELD`        | `Unset {field}`                                 |
| `UI_FORM_CLEAR_FIELD`        | `Clear {field}`                                 |
| `UI_FORM_REMOVE_VALUE`       | `Remove {value}`                                |
| `UI_FORM_NO_MATCHES`         | `No matches`                                    |
| `UI_FORM_NO_RESULTS`         | `No results`                                    |
| `UI_FORM_SEARCH_FAILED`      | `The search failed. Press Enter to try again.`  |
| `UI_FORM_SEE_ALL`            | `See all`                                       |
| `UI_FORM_BROWSE`             | `Browse {field}`                                |
| `UI_FORM_PICK_HINT`          | `Double-click a row or press Enter to pick it.` |
| `UI_FORM_SWITCH`             | `Switch`                                        |
| `UI_FORM_SWITCH_TYPE`        | `Switch type — current: {type}`                 |
| `UI_FORM_DECIMALS_OF`        | `decimals of {field}`                           |
| `UI_FORM_CHOOSE_CURRENCY`    | `Choose a currency first`                       |
| `UI_FORM_UNKNOWN_CURRENCY`   | `The currency {currency} is not known here`     |
| `UI_FORM_AMOUNT_TOO_LARGE`   | `This amount is too large`                      |
| `UI_FORM_RECORD_EXISTS`      | `A record with this {fields} already exists`    |
| `UI_FORM_NOT_FOUND`          | `This {fields} does not exist`                  |
| `UI_FORM_NOT_FOUND_TOGETHER` | `This combination of {fields} does not exist`   |
| `UI_FORM_HIDDEN_PLACEHOLDER` | `(hidden — enter a value to replace)`           |
| `UI_FORM_TYPE_OBJECT`        | `Object`                                        |
| `UI_FORM_TYPE_STRING`        | `String`                                        |
| `UI_FORM_TYPE_NUMBER`        | `Number`                                        |
| `UI_FORM_TYPE_BOOLEAN`       | `Boolean`                                       |
| `UI_FORM_TYPE_DATE`          | `Date`                                          |
| `UI_FORM_TYPE_ITEM`          | `Item`                                          |
| `UI_FORM_TYPE_ARRAY`         | `Array`                                         |
| `UI_FORM_TYPE_TUPLE`         | `Tuple`                                         |

## Tables

| Code                             | English text                                                                                                |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `UI_TABLE_VALUE`                 | `Value`                                                                                                     |
| `UI_TABLE_ACTIONS`               | `Actions`                                                                                                   |
| `UI_TABLE_ROW_ACTIONS`           | `Row actions`                                                                                               |
| `UI_TABLE_MORE_ACTIONS`          | `More actions`                                                                                              |
| `UI_TABLE_MORE_ACTIONS_RUNNING`  | `More actions, running`                                                                                     |
| `UI_TABLE_MORE_FILTERS`          | `More filters`                                                                                              |
| `UI_TABLE_SELECT_ALL_ROWS`       | `Select all rows`                                                                                           |
| `UI_TABLE_SELECT_ROW`            | `Select row`                                                                                                |
| `UI_TABLE_SELECT_ROW_REASON`     | `Select row, {reason}`                                                                                      |
| `UI_TABLE_SELECT_ROW_DISABLED`   | `Select row, not selectable`                                                                                |
| `UI_TABLE_SELECTED_PAGE_ONE`     | `The 1 row on this page is selected.`                                                                       |
| `UI_TABLE_SELECTED_PAGE`         | `All {count} rows on this page are selected.`                                                               |
| `UI_TABLE_SELECTED_LOADED_ONE`   | `The 1 row loaded is selected.`                                                                             |
| `UI_TABLE_SELECTED_LOADED`       | `All {count} rows loaded are selected.`                                                                     |
| `UI_TABLE_SELECTED_MATCHING_ONE` | `1 matching row is selected.`                                                                               |
| `UI_TABLE_SELECTED_MATCHING`     | `All {count} matching rows are selected.`                                                                   |
| `UI_TABLE_SELECT_ALL_MATCHING`   | `Select all {count} matching`                                                                               |
| `UI_TABLE_LOAD_FAILED`           | `Failed to load values`                                                                                     |
| `UI_TABLE_QUERY_TOO_LONG`        | `The filters are too long for the server. Remove some values.`                                              |
| `UI_TABLE_NO_MATCHING`           | `No matching values`                                                                                        |
| `UI_TABLE_NO_MATCH_SEARCH`       | `No entries match {term}. Try a different search.`                                                          |
| `UI_TABLE_NO_MATCH_FILTERS`      | `No entries match the current filters.`                                                                     |
| `UI_TABLE_NO_ENTRIES`            | `No entries available`                                                                                      |
| `UI_TABLE_CLEAR_FILTERS`         | `Clear filters`                                                                                             |
| `UI_TABLE_RECORDS_ONE`           | `{count} record`                                                                                            |
| `UI_TABLE_RECORDS`               | `{count} records`                                                                                           |
| `UI_TABLE_VIEW_ITEMS_ONE`        | `View {count} item`                                                                                         |
| `UI_TABLE_VIEW_ITEMS`            | `View {count} items`                                                                                        |
| `UI_TABLE_VIEW_OBJECT`           | `View object`                                                                                               |
| `UI_TABLE_ROWS_ONE`              | `{count} row`                                                                                               |
| `UI_TABLE_ROWS`                  | `{count} rows`                                                                                              |
| `UI_TABLE_QUICK_VIEW_OF`         | `Quick view of {name}`                                                                                      |
| `UI_TABLE_QUICK_VIEW_OPEN`       | `Open {record}`                                                                                             |
| `UI_TABLE_QUICK_VIEW_LOADING`    | `Loading…`                                                                                                  |
| `UI_TABLE_QUICK_VIEW_NONE`       | `There is nothing to show here.`                                                                            |
| `UI_TABLE_QUICK_VIEW_FAILED`     | `This could not be loaded.`                                                                                 |
| `UI_TABLE_SORT`                  | `Sort`                                                                                                      |
| `UI_TABLE_ASCENDING`             | `Ascending`                                                                                                 |
| `UI_TABLE_DESCENDING`            | `Descending`                                                                                                |
| `UI_TABLE_FILTER_MENU`           | `Filter...`                                                                                                 |
| `UI_TABLE_FIT_WIDTH`             | `Fit width`                                                                                                 |
| `UI_TABLE_RESET_WIDTH`           | `Reset width`                                                                                               |
| `UI_TABLE_HIDE_COLUMN`           | `Hide column`                                                                                               |
| `UI_TABLE_SETTINGS`              | `Table Settings`                                                                                            |
| `UI_TABLE_SETTINGS_DESCRIPTION`  | `Choose which columns are visible, which fields appear in the filter bar, and the sort order of the table.` |
| `UI_TABLE_COLUMNS`               | `Columns`                                                                                                   |
| `UI_TABLE_FILTERS`               | `Filters`                                                                                                   |
| `UI_TABLE_SORTERS`               | `Sorters`                                                                                                   |
| `UI_TABLE_GROUPS`                | `Groups`                                                                                                    |
| `UI_TABLE_CLIENT_SORTER`         | `client`                                                                                                    |
| `UI_TABLE_COLUMNS_VISIBLE`       | `{count} of {total} columns visible`                                                                        |
| `UI_TABLE_FILTERS_SHOWN`         | `{count} of {total} filterable columns shown as filter pills`                                               |
| `UI_TABLE_SORTERS_ACTIVE`        | `{count} of {total} sortable columns in effect`                                                             |
| `UI_TABLE_COLUMNS_HINT`          | `Checked columns are rendered in the table. Drag rows to reorder.`                                          |
| `UI_TABLE_FILTERS_HINT`          | `Checked columns appear in the filter bar for quick filtering.`                                             |
| `UI_TABLE_SORTERS_HINT`          | `Rows are ordered by these fields, top-to-bottom.`                                                          |
| `UI_TABLE_SORT_PRIORITY`         | `Sort priority {n}`                                                                                         |
| `UI_TABLE_SORT_DIRECTION`        | `Sort direction`                                                                                            |
| `UI_TABLE_ASC`                   | `↑ Asc`                                                                                                     |
| `UI_TABLE_DESC`                  | `↓ Desc`                                                                                                    |
| `UI_TABLE_LOCKED`                | `Locked`                                                                                                    |
| `UI_TABLE_NONE`                  | `None`                                                                                                      |
| `UI_TABLE_MOVE_TOP`              | `Move to top`                                                                                               |
| `UI_TABLE_MOVE_UP`               | `Move up`                                                                                                   |
| `UI_TABLE_MOVE_DOWN`             | `Move down`                                                                                                 |
| `UI_TABLE_MOVE_BOTTOM`           | `Move to bottom`                                                                                            |

## Groups and totals

| Code                               | English text                                                                            |
| ---------------------------------- | --------------------------------------------------------------------------------------- |
| `UI_GROUP_BY`                      | `Group by`                                                                              |
| `UI_GROUP_TOTALS`                  | `Totals`                                                                                |
| `UI_GROUP_COLUMN`                  | `Group`                                                                                 |
| `UI_GROUP_TOTAL`                   | `Total`                                                                                 |
| `UI_GROUP_ROW_COUNT`               | `Rows`                                                                                  |
| `UI_GROUP_ADD`                     | `Add group`                                                                             |
| `UI_GROUP_SETTINGS`                | `Groups and totals`                                                                     |
| `UI_GROUP_SETTINGS_DESCRIPTION`    | `Choose the groups and totals of the table, and which fields appear in the filter bar.` |
| `UI_GROUP_ADD_LEVEL`               | `Add a level`                                                                           |
| `UI_GROUP_ADD_TOTAL`               | `Add a total`                                                                           |
| `UI_GROUP_AGAIN`                   | `again`                                                                                 |
| `UI_GROUP_ADD_GROUPS`              | `Add a group`                                                                           |
| `UI_GROUP_ADD_TOTALS`              | `Add totals`                                                                            |
| `UI_GROUP_NO_LEVELS`               | `Choose what to split the totals by.`                                                   |
| `UI_GROUP_NO_TOTALS`               | `Choose what to add up.`                                                                |
| `UI_GROUP_USUAL_TOTALS`            | `Show the usual totals`                                                                 |
| `UI_GROUP_NOTHING_FOUND`           | `Nothing found`                                                                         |
| `UI_GROUP_REORDER`                 | `Move {name}: arrow up and down`                                                        |
| `UI_GROUP_PLACE`                   | `{name}, {n} of {count}`                                                                |
| `UI_GROUP_REMOVED`                 | `{name} removed`                                                                        |
| `UI_GROUP_PERIOD`                  | `Period`                                                                                |
| `UI_GROUP_LEVEL`                   | `Level {n}`                                                                             |
| `UI_GROUP_LEVEL_UP`                | `One level up`                                                                          |
| `UI_GROUP_LEVEL_DOWN`              | `One level down`                                                                        |
| `UI_GROUP_OPEN_ALL`                | `Open all`                                                                              |
| `UI_GROUP_OPEN_ALL_STOPPED`        | `Opened the first {count} groups. Press Open all again for more.`                       |
| `UI_GROUP_CLOSE_ALL`               | `Close all`                                                                             |
| `UI_GROUP_OPENED_ONE`              | `{group}: {count} group`                                                                |
| `UI_GROUP_OPENED`                  | `{group}: {count} groups`                                                               |
| `UI_GROUP_SHOW_ROWS`               | `show rows`                                                                             |
| `UI_GROUP_MORE`                    | `More groups`                                                                           |
| `UI_GROUP_MORE_IN`                 | `More groups in {group}`                                                                |
| `UI_GROUP_FAILED`                  | `These groups could not be loaded.`                                                     |
| `UI_GROUP_TOTALS_FAILED`           | `The totals could not be loaded.`                                                       |
| `UI_GROUP_TRY_AGAIN`               | `Try again`                                                                             |
| `UI_GROUP_NO_SEARCH`               | `There are no totals while you search.`                                                 |
| `UI_GROUP_CLEAR_SEARCH`            | `Clear search`                                                                          |
| `UI_GROUP_NOTHING`                 | `There are no totals to show for you here.`                                             |
| `UI_GROUP_SORT_BY`                 | `Sort by {field}`                                                                       |
| `UI_GROUP_SORT_GROUPS_BY`          | `Sort groups by`                                                                        |
| `UI_GROUP_LARGEST_FIRST`           | `Largest first`                                                                         |
| `UI_GROUP_SMALLEST_FIRST`          | `Smallest first`                                                                        |
| `UI_GROUP_FIRST_TO_LAST`           | `First to last`                                                                         |
| `UI_GROUP_LAST_TO_FIRST`           | `Last to first`                                                                         |
| `UI_GROUP_MOVE_LEFT`               | `Move left`                                                                             |
| `UI_GROUP_MOVE_RIGHT`              | `Move right`                                                                            |
| `UI_GROUP_ANOTHER_COLUMN`          | `Another column`                                                                        |
| `UI_GROUP_ROWS_COLUMNS`            | `Columns and sorters`                                                                   |
| `UI_GROUP_ROWS_PAGE`               | `Open as a page`                                                                        |
| `UI_GROUP_ROWS_ALL`                | `All {rows}`                                                                            |
| `UI_GROUP_ROWS_ALL_UNKNOWN`        | `All rows`                                                                              |
| `UI_GROUP_ROWS_FIRST`              | `The first {shown} of {rows}`                                                           |
| `UI_GROUP_ROWS_FIRST_UNKNOWN_ONE`  | `The first row`                                                                         |
| `UI_GROUP_ROWS_FIRST_UNKNOWN`      | `The first {shown} rows`                                                                |
| `UI_GROUP_ROWS_FAILED`             | `These rows could not be loaded.`                                                       |
| `UI_GROUP_ROWS_NONE`               | `No rows any more.`                                                                     |
| `UI_GROUP_ROWS_OPENED`             | `{group}: {rows}`                                                                       |
| `UI_GROUP_ROWS_OPENED_FIRST`       | `{group}: {shown} of {rows}`                                                            |
| `UI_GROUP_ONE_UNIT`                | `Filter by one unit first`                                                              |
| `UI_GROUP_EMPTY_TEXT`              | `(empty text)`                                                                          |
| `UI_GROUP_WEEK`                    | `Week of {date}`                                                                        |
| `UI_GROUP_QUARTER`                 | `Q{quarter} {year}`                                                                     |
| `UI_GROUP_FN_SUM`                  | `Sum`                                                                                   |
| `UI_GROUP_FN_AVG`                  | `Average`                                                                               |
| `UI_GROUP_FN_MIN`                  | `Minimum`                                                                               |
| `UI_GROUP_FN_MAX`                  | `Maximum`                                                                               |
| `UI_GROUP_FN_COUNT`                | `Count`                                                                                 |
| `UI_GROUP_FN_COUNT_DISTINCT`       | `Different values`                                                                      |
| `UI_GROUP_FN_COUNT_DISTINCT_SHORT` | `Different`                                                                             |
| `UI_GROUP_FN_PREVIOUS`             | `Previous function`                                                                     |
| `UI_GROUP_FN_NEXT`                 | `Next function`                                                                         |
| `UI_GROUP_FN_TAKEN`                | `has a column`                                                                          |
| `UI_GROUP_PERIOD_HOUR`             | `Hour`                                                                                  |
| `UI_GROUP_PERIOD_DAY`              | `Day`                                                                                   |
| `UI_GROUP_PERIOD_WEEK`             | `Week`                                                                                  |
| `UI_GROUP_PERIOD_MONTH`            | `Month`                                                                                 |
| `UI_GROUP_PERIOD_QUARTER`          | `Quarter`                                                                               |
| `UI_GROUP_PERIOD_YEAR`             | `Year`                                                                                  |

## Charts

| Code                            | English text                         |
| ------------------------------- | ------------------------------------ |
| `UI_CHART_BY_FIELD`             | `{total} by {field}`                 |
| `UI_CHART_BY_HOUR`              | `{total} by hour`                    |
| `UI_CHART_BY_DAY`               | `{total} by day`                     |
| `UI_CHART_BY_WEEK`              | `{total} by week`                    |
| `UI_CHART_BY_MONTH`             | `{total} by month`                   |
| `UI_CHART_BY_QUARTER`           | `{total} by quarter`                 |
| `UI_CHART_BY_YEAR`              | `{total} by year`                    |
| `UI_CHART_TOTAL_AVG`            | `Average {field}`                    |
| `UI_CHART_TOTAL_MIN`            | `Minimum {field}`                    |
| `UI_CHART_TOTAL_MAX`            | `Maximum {field}`                    |
| `UI_CHART_TOTAL_COUNT`          | `Number of {field} values`           |
| `UI_CHART_TOTAL_COUNT_DISTINCT` | `Number of different {field} values` |
| `UI_CHART_TREND_HOUR`           | `Trend: {change} per hour`           |
| `UI_CHART_TREND_DAY`            | `Trend: {change} per day`            |
| `UI_CHART_TREND_WEEK`           | `Trend: {change} per week`           |
| `UI_CHART_TREND_MONTH`          | `Trend: {change} per month`          |
| `UI_CHART_TREND_QUARTER`        | `Trend: {change} per quarter`        |
| `UI_CHART_TREND_YEAR`           | `Trend: {change} per year`           |
| `UI_CHART_OTHERS`               | `Others`                             |
| `UI_CHART_LAST`                 | `only the last {count}`              |
| `UI_CHART_NO_VALUE`             | `no value`                           |
| `UI_CHART_FAILED`               | `The chart could not be loaded.`     |
| `UI_CHART_MENU`                 | `Change this chart`                  |
| `UI_CHART_MENU_BY`              | `By`                                 |
| `UI_CHART_MENU_TOTAL`           | `Shows`                              |

## Key figures

| Code                     | English text                                              |
| ------------------------ | --------------------------------------------------------- |
| `UI_KPI_TITLE`           | `Key figures`                                             |
| `UI_KPI_COMPARED`        | `compared with {period}.`                                 |
| `UI_KPI_PERIOD`          | `{period}.`                                               |
| `UI_KPI_PERIOD_ALL`      | `All time.`                                               |
| `UI_KPI_PERIOD_SEVERAL`  | `Several periods.`                                        |
| `UI_KPI_PERIOD_UNTIL`    | `Until {date}.`                                           |
| `UI_KPI_PERIOD_FROM`     | `From {date}.`                                            |
| `UI_KPI_WHY_ALL`         | `Choose a period to compare it with an earlier one.`      |
| `UI_KPI_WHY_OPEN`        | `Choose its first day as well to compare it.`             |
| `UI_KPI_WHY_SEVERAL`     | `Choose one to compare it.`                               |
| `UI_KPI_WHY_UNCLEAR`     | `This filter on {field} cannot be compared.`              |
| `UI_KPI_WHY_AHEAD`       | `There is nothing to compare yet.`                        |
| `UI_KPI_WHY_OTHER`       | `Another filter limits the time, so nothing is compared.` |
| `UI_KPI_WHY_NOTHING`     | `There is nothing in {period} to compare with.`           |
| `UI_KPI_WHY_BEGINS`      | `The data begin only on {date}, so nothing is compared.`  |
| `UI_KPI_WHY_BEGINS_LATE` | `The data begin too late for a comparison.`               |
| `UI_KPI_LINES`           | `Lines: {period}.`                                        |
| `UI_KPI_LINE_POINT`      | `{period}: {total}`                                       |
| `UI_KPI_FROM`            | `from {total}`                                            |
| `UI_KPI_OF_TARGET`       | `of the target {total}`                                   |
| `UI_KPI_NOTHING_BEFORE`  | `nothing before`                                          |
| `UI_KPI_NO_CHANGE`       | `No change`                                               |
| `UI_KPI_ALL_CURRENCIES`  | `all currencies`                                          |
| `UI_KPI_ALL_UNITS`       | `all units`                                               |
| `UI_KPI_NO_ROWS`         | `No rows with these filters`                              |
| `UI_KPI_FAILED`          | `The key figures could not be loaded.`                    |

## Export

| Code                            | English text                                                                                |
| ------------------------------- | ------------------------------------------------------------------------------------------- |
| `UI_EXPORT`                     | `Export`                                                                                    |
| `UI_EXPORT_RUNNING`             | `Export is running`                                                                         |
| `UI_EXPORT_PROGRESS_ONE`        | `{count} of {total} row`                                                                    |
| `UI_EXPORT_PROGRESS`            | `{count} of {total} rows`                                                                   |
| `UI_EXPORT_PROGRESS_OPEN_ONE`   | `{count} row`                                                                               |
| `UI_EXPORT_PROGRESS_OPEN`       | `{count} rows`                                                                              |
| `UI_EXPORT_PROGRESS_GROUPS_ONE` | `{count} group`                                                                             |
| `UI_EXPORT_PROGRESS_GROUPS`     | `{count} groups`                                                                            |
| `UI_EXPORT_CANCEL`              | `Cancel the export`                                                                         |
| `UI_EXPORT_CANCELLED`           | `Export cancelled`                                                                          |
| `UI_EXPORT_DONE`                | `Export finished`                                                                           |
| `UI_EXPORT_FAILED`              | `The export did not work, and nothing was saved. Try again.`                                |
| `UI_EXPORT_OFFLINE`             | `The connection was lost, and nothing was saved. Try again when it is back.`                |
| `UI_EXPORT_TOO_MANY_ROWS`       | `Excel holds {max} rows in a sheet at most. Filter the table to fewer rows first.`          |
| `UI_EXPORT_WRITER_NOT_LOADED`   | `The part that writes Excel files could not be loaded. Try again, or load the page anew.`   |
| `UI_EXPORT_NO_NAMES`            | `The file is saved, but the names in {columns} could not be read. It has their codes only.` |
| `UI_EXPORT_DESCRIPTION`         | `What the file has, and how it starts.`                                                     |
| `UI_EXPORT_ROWS_ONE`            | `{count} row`                                                                               |
| `UI_EXPORT_ROWS`                | `{count} rows`                                                                              |
| `UI_EXPORT_ROWS_ALL`            | `All rows`                                                                                  |
| `UI_EXPORT_GROUPS_OF_ONE`       | `The groups of {count} row`                                                                 |
| `UI_EXPORT_GROUPS_OF`           | `The groups of {count} rows`                                                                |
| `UI_EXPORT_GROUPS_ALL`          | `All groups`                                                                                |
| `UI_EXPORT_LONG`                | `So many rows can take a minute. You can go on working here meanwhile.`                     |
| `UI_EXPORT_TOO_LONG`            | `An Excel sheet holds {max} rows. Set more filters, or take CSV.`                           |
| `UI_EXPORT_LAST_TIME`           | `These are your settings from last time.`                                                   |
| `UI_EXPORT_USUAL`               | `Back to the usual ones`                                                                    |
| `UI_EXPORT_FILE`                | `File`                                                                                      |
| `UI_EXPORT_CONTENT`             | `Contents`                                                                                  |
| `UI_EXPORT_CONTENT_ROWS`        | `Rows`                                                                                      |
| `UI_EXPORT_CONTENT_GROUPS`      | `Groups`                                                                                    |
| `UI_EXPORT_CONTENT_BOTH`        | `Both`                                                                                      |
| `UI_EXPORT_NAMES`               | `Names`                                                                                     |
| `UI_EXPORT_AS_SHOWN`            | `As in the table`                                                                           |
| `UI_EXPORT_NAME`                | `Name`                                                                                      |
| `UI_EXPORT_KEY`                 | `ID`                                                                                        |
| `UI_EXPORT_NAME_AND_KEY`        | `Name and ID`                                                                               |
| `UI_EXPORT_DIFFERS`             | `differs, see Columns`                                                                      |
| `UI_EXPORT_CHOICE_TEXT`         | `Text`                                                                                      |
| `UI_EXPORT_CHOICE_CODE`         | `Code`                                                                                      |
| `UI_EXPORT_CHOICE_BOTH`         | `Text and code`                                                                             |
| `UI_EXPORT_ALSO`                | `Also`                                                                                      |
| `UI_EXPORT_TOTALS`              | `Totals below`                                                                              |
| `UI_EXPORT_FILTERS`             | `A sheet with the filters`                                                                  |
| `UI_EXPORT_ONLY_EXCEL`          | `only in Excel`                                                                             |
| `UI_EXPORT_COLUMNS_ALL`         | `all {count} of the table`                                                                  |
| `UI_EXPORT_COLUMNS_SOME`        | `{count} of {total}`                                                                        |
| `UI_EXPORT_COLUMN_AS`           | `{label} in the file`                                                                       |
| `UI_EXPORT_PREVIEW`             | `How the file starts`                                                                       |
| `UI_EXPORT_SHEETS`              | `Sheets`                                                                                    |
| `UI_EXPORT_MORE_ROWS_ONE`       | `and {count} more row`                                                                      |
| `UI_EXPORT_MORE_ROWS`           | `and {count} more rows`                                                                     |
| `UI_EXPORT_MORE_ROWS_OPEN`      | `and all other rows`                                                                        |
| `UI_EXPORT_MORE_GROUPS`         | `and all other groups`                                                                      |
| `UI_EXPORT_HIDE`                | `Hide`                                                                                      |
| `UI_EXPORT_HIDE_HINT`           | `You can hide this and go on working. The button on the page shows how far it is.`          |
| `UI_EXPORT_CURRENCY`            | `Currency`                                                                                  |
| `UI_EXPORT_UNIT`                | `Unit`                                                                                      |
| `UI_EXPORT_ID`                  | `{label} ID`                                                                                |
| `UI_EXPORT_CODE`                | `{label} code`                                                                              |
| `UI_EXPORT_RAW`                 | `{label} (stored value)`                                                                    |
| `UI_EXPORT_TEXT`                | `{label} (text)`                                                                            |
| `UI_EXPORT_DATE`                | `Exported on`                                                                               |
| `UI_EXPORT_SEARCH`              | `Search`                                                                                    |
| `UI_EXPORT_ROWS_CUT`            | `There are more rows. Only the first {count} are in this file.`                             |
| `UI_EXPORT_GROUPS_CUT`          | `There are more groups. Only {count} are in this file.`                                     |

## Filters

| Code                           | English text                                                    |
| ------------------------------ | --------------------------------------------------------------- |
| `UI_FILTER_TITLE`              | `Filter`                                                        |
| `UI_FILTER_DESCRIPTION`        | `Build the filter conditions applied to this column.`           |
| `UI_FILTER_VALUES`             | `Values`                                                        |
| `UI_FILTER_CONDITIONS`         | `Conditions`                                                    |
| `UI_FILTER_APPLIED_ONE`        | `{count} condition applied`                                     |
| `UI_FILTER_APPLIED`            | `{count} conditions applied`                                    |
| `UI_FILTER_SEE_ALL`            | `See All ({count})`                                             |
| `UI_FILTER_OPEN_DIALOG`        | `Open filter dialog (F4)`                                       |
| `UI_FILTER_DATE_PLACEHOLDER`   | `YYYY-MM-DD`                                                    |
| `UI_FILTER_VALUE_PLACEHOLDER`  | `Value...`                                                      |
| `UI_FILTER_FROM`               | `From`                                                          |
| `UI_FILTER_TO`                 | `To`                                                            |
| `UI_FILTER_PICK_TIME`          | `Pick a time`                                                   |
| `UI_FILTER_CLEAR_VALUE`        | `Clear value`                                                   |
| `UI_FILTER_ADD_CONDITION`      | `+ Add condition`                                               |
| `UI_FILTER_REMOVE_CONDITION`   | `Remove condition`                                              |
| `UI_FILTER_QUICK`              | `Quick:`                                                        |
| `UI_FILTER_SHOW_FILTERS`       | `Show filters`                                                  |
| `UI_FILTER_HIDE_FILTERS`       | `Hide filters`                                                  |
| `UI_FILTER_CUSTOM`             | `Custom filter`                                                 |
| `UI_FILTER_COUNT_NONE`         | `No filters`                                                    |
| `UI_FILTER_COUNT_ONE`          | `{count} filter`                                                |
| `UI_FILTER_COUNT`              | `{count} filters`                                               |
| `UI_FILTER_REMOVE_CUSTOM`      | `Remove custom filter`                                          |
| `UI_FILTER_ONE_CURRENCY`       | `Filter by one currency first`                                  |
| `UI_FILTER_VALUES_COUNT`       | `{count} values`                                                |
| `UI_FILTER_NOT_IN_LINK`        | `Too long for the link.`                                        |
| `UI_FILTER_NOT_IN_LINK_SAVE`   | `Too long for the link. Save it as a view to keep or share it.` |
| `UI_FILTER_PASTE_ADDED_ONE`    | `{count} value added`                                           |
| `UI_FILTER_PASTE_ADDED`        | `{count} values added`                                          |
| `UI_FILTER_PASTE_REST_ONE`     | `{count} does not fit: {values}`                                |
| `UI_FILTER_PASTE_REST`         | `{count} do not fit: {values}`                                  |
| `UI_FILTER_PASTE_UNKNOWN_ONE`  | `{count} is not in the list: {values}`                          |
| `UI_FILTER_PASTE_UNKNOWN`      | `{count} are not in the list: {values}`                         |
| `UI_FILTER_PASTE_KNOWN_ONE`    | `{count} was there already`                                     |
| `UI_FILTER_PASTE_KNOWN`        | `{count} were there already`                                    |
| `UI_FILTER_PASTE_UNCHECKED`    | `Not compared with the list`                                    |
| `UI_FILTER_PASTE_CHECKING`     | `Looking the values up…`                                        |
| `UI_FILTER_PASTE_TOO_MANY`     | `{count} values are too many. A filter takes {max}.`            |
| `UI_FILTER_PASTE_TOO_LONG_ONE` | `{count} value is too long for one request.`                    |
| `UI_FILTER_PASTE_TOO_LONG`     | `{count} values are too long for one request. Paste fewer.`     |
| `UI_FILTER_PASTE_UNDO`         | `Undo`                                                          |
| `UI_FILTER_PASTE_WHOLE`        | `Use as one value`                                              |
| `UI_FILTER_SHOW_MORE`          | `Show {count} more`                                             |
| `UI_FILTER_COND_EQ`            | `equals`                                                        |
| `UI_FILTER_COND_NE`            | `not equals`                                                    |
| `UI_FILTER_COND_GT`            | `greater than`                                                  |
| `UI_FILTER_COND_GTE`           | `greater or equal`                                              |
| `UI_FILTER_COND_LT`            | `less than`                                                     |
| `UI_FILTER_COND_LTE`           | `less or equal`                                                 |
| `UI_FILTER_COND_CONTAINS`      | `contains`                                                      |
| `UI_FILTER_COND_STARTS`        | `starts with`                                                   |
| `UI_FILTER_COND_ENDS`          | `ends with`                                                     |
| `UI_FILTER_COND_BW`            | `between`                                                       |
| `UI_FILTER_COND_NULL`          | `is empty`                                                      |
| `UI_FILTER_COND_NOT_NULL`      | `is not empty`                                                  |
| `UI_FILTER_COND_REGEX`         | `matches pattern`                                               |
| `UI_FILTER_DATE_EQ`            | `on`                                                            |
| `UI_FILTER_DATE_NE`            | `not on`                                                        |
| `UI_FILTER_DATE_LT`            | `before`                                                        |
| `UI_FILTER_DATE_LTE`           | `on or before`                                                  |
| `UI_FILTER_DATE_GT`            | `after`                                                         |
| `UI_FILTER_DATE_GTE`           | `on or after`                                                   |
| `UI_FILTER_CHIP`               | `{field} {condition} {value}`                                   |
| `UI_FILTER_CHIP_EMPTY`         | `{field}: empty`                                                |
| `UI_FILTER_CHIP_NOT_EMPTY`     | `{field}: not empty`                                            |
| `UI_FILTER_CHIP_BETWEEN`       | `{field}: {from} – {to}`                                        |
| `UI_FILTER_CHIP_COUNT`         | `{field}: {count} conditions`                                   |
| `UI_FILTER_CHIP_IN`            | `{field} is one of {values}`                                    |
| `UI_FILTER_CHIP_NOT_IN`        | `{field} is none of {values}`                                   |
| `UI_FILTER_CHIP_SOME`          | `{field} has some ({filter})`                                   |
| `UI_FILTER_CHIP_NONE`          | `{field} has none ({filter})`                                   |
| `UI_FILTER_CHIP_ANY`           | `any`                                                           |
| `UI_FILTER_CHIP_NOT`           | `not ({filter})`                                                |
| `UI_FILTER_AND`                | `and`                                                           |
| `UI_FILTER_OR`                 | `or`                                                            |
| `UI_FILTER_EMPTY`              | `empty`                                                         |
| `UI_FILTER_NOT_EMPTY`          | `not empty`                                                     |
| `UI_FILTER_ON_DATE`            | `on {date}`                                                     |
| `UI_FILTER_IN_MONTH`           | `in {date}`                                                     |
| `UI_FILTER_NOT_ON_DATE`        | `not on {date}`                                                 |
| `UI_FILTER_BEFORE_DATE`        | `before {date}`                                                 |
| `UI_FILTER_ON_OR_BEFORE_DATE`  | `on or before {date}`                                           |
| `UI_FILTER_AFTER_DATE`         | `after {date}`                                                  |
| `UI_FILTER_ON_OR_AFTER_DATE`   | `on or after {date}`                                            |
| `UI_FILTER_TODAY`              | `today`                                                         |
| `UI_FILTER_YESTERDAY`          | `yesterday`                                                     |
| `UI_FILTER_DAYS_AGO`           | `{count} days ago`                                              |
| `UI_FILTER_THIS_WEEK`          | `this week`                                                     |
| `UI_FILTER_LAST_WEEK`          | `last week`                                                     |
| `UI_FILTER_WEEKS_AGO`          | `{count} weeks ago`                                             |
| `UI_FILTER_THIS_MONTH`         | `this month`                                                    |
| `UI_FILTER_LAST_MONTH`         | `last month`                                                    |
| `UI_FILTER_MONTHS_AGO`         | `{count} months ago`                                            |
| `UI_FILTER_THIS_YEAR`          | `this year`                                                     |
| `UI_FILTER_LAST_YEAR`          | `last year`                                                     |
| `UI_FILTER_YEARS_AGO`          | `{count} years ago`                                             |

## Date shortcuts

| Code                      | English text     |
| ------------------------- | ---------------- |
| `UI_DATE_TODAY`           | `Today`          |
| `UI_DATE_YESTERDAY`       | `Yesterday`      |
| `UI_DATE_LAST_7_DAYS`     | `Last 7 days`    |
| `UI_DATE_LAST_30_DAYS`    | `Last 30 days`   |
| `UI_DATE_THIS_WEEK`       | `This week`      |
| `UI_DATE_LAST_WEEK`       | `Last week`      |
| `UI_DATE_THIS_MONTH`      | `This month`     |
| `UI_DATE_LAST_MONTH`      | `Last month`     |
| `UI_DATE_THIS_YEAR`       | `This year`      |
| `UI_DATES_LAST_7_DAYS`    | `Last 7 Days`    |
| `UI_DATES_LAST_30_DAYS`   | `Last 30 Days`   |
| `UI_DATES_MONTH_TO_DATE`  | `Month to Date`  |
| `UI_DATES_LAST_90_DAYS`   | `Last 90 Days`   |
| `UI_DATES_LAST_6_MONTHS`  | `Last 6 Months`  |
| `UI_DATES_LAST_12_MONTHS` | `Last 12 Months` |
| `UI_DATES_YEAR_TO_DATE`   | `Year to Date`   |

## Actions of a table

| Code                          | English text                                                     |
| ----------------------------- | ---------------------------------------------------------------- |
| `UI_ACTION_DELETE`            | `Delete`                                                         |
| `UI_ACTION_DELETE_ONE`        | `Delete item $1?`                                                |
| `UI_ACTION_DELETE_MANY`       | `Delete $N items?`                                               |
| `UI_ACTION_RUNNING`           | `{action}, running`                                              |
| `UI_ACTION_FINISHED`          | `{action} finished`                                              |
| `UI_ACTION_FAILED`            | `{action} failed`                                                |
| `UI_ACTION_PROCEED`           | `Proceed`                                                        |
| `UI_ACTION_NO_FORM`           | `Action does not declare an input form.`                         |
| `UI_ACTION_PROVIDE_INPUT`     | `Provide the input for {action}.`                                |
| `UI_ACTION_LOADING_FORM`      | `Loading form…`                                                  |
| `UI_ACTION_MORE_IDS`          | `{count} more…`                                                  |
| `UI_ACTION_AT_MOST`           | `At most {rows}`                                                 |
| `UI_ACTION_QUERY_UNSUPPORTED` | `Not available for all matching rows — select rows individually` |
| `UI_ACTION_RUN_ON`            | `Run “{action}” on {rows}?`                                      |
| `UI_ACTION_TARGET_CHANGED`    | `The rows matching the query changed. {question}`                |

## Saved views

| Code                               | English text                                                                |
| ---------------------------------- | --------------------------------------------------------------------------- |
| `UI_PRESET_STANDARD`               | `Standard`                                                                  |
| `UI_PRESET_SYSTEM`                 | `System`                                                                    |
| `UI_PRESET_MINE`                   | `My presets`                                                                |
| `UI_PRESET_FAVORITES`              | `Favorites`                                                                 |
| `UI_PRESET_SHARED`                 | `Shared by others`                                                          |
| `UI_PRESET_COPY_OF`                | `Copy of {name}`                                                            |
| `UI_PRESET_SAVE_FAILED`            | `Could not save the preset.`                                                |
| `UI_PRESET_LIMIT_REACHED_ONE`      | `There is {limit} preset already. Delete it first.`                         |
| `UI_PRESET_LIMIT_REACHED`          | `There are {limit} presets already. Delete one first.`                      |
| `UI_PRESET_STORE_FULL`             | `This browser has no more room for presets.`                                |
| `UI_PRESET_CHANGE_FAILED`          | `The change could not be saved.`                                            |
| `UI_PRESET_FIELDS_UNAVAILABLE`     | `Some fields in this preset aren't available to you.`                       |
| `UI_PRESET_SAVE_AS`                | `Save as…`                                                                  |
| `UI_PRESET_RESET`                  | `Reset changes`                                                             |
| `UI_PRESET_MANAGE`                 | `Manage presets…`                                                           |
| `UI_PRESET_SAVE_AS_TITLE`          | `Save as new preset`                                                        |
| `UI_PRESET_NAME`                   | `Name`                                                                      |
| `UI_PRESET_SAVE_ASPECTS`           | `Save:`                                                                     |
| `UI_PRESET_RESIDUAL_NOT_SAVED`     | `Custom filter conditions are not saved with presets.`                      |
| `UI_PRESET_MAKE_PUBLIC`            | `Make public`                                                               |
| `UI_PRESET_ASPECT_COLUMNS`         | `Displayed Columns`                                                         |
| `UI_PRESET_ASPECT_FILTERS`         | `Displayed Filters`                                                         |
| `UI_PRESET_ASPECT_FILTER_OPS`      | `Filter conditions`                                                         |
| `UI_PRESET_ASPECT_SORTERS`         | `Sorters`                                                                   |
| `UI_PRESET_ASPECT_PAGE_SIZE`       | `Page size`                                                                 |
| `UI_PRESET_ASPECT_GROUPING`        | `Groups and totals`                                                         |
| `UI_PRESET_ASPECT_CHARTS`          | `Charts`                                                                    |
| `UI_PRESET_DIALOG_TITLE`           | `Presets`                                                                   |
| `UI_PRESET_DIALOG_DESCRIPTION`     | `Rename, share, favorite, pin as default or delete your saved table views.` |
| `UI_PRESET_DIALOG_DESCRIPTION_OWN` | `Rename, pin as default or delete your saved table views.`                  |
| `UI_PRESET_SEARCH`                 | `Search by name or owner…`                                                  |
| `UI_PRESET_SEARCH_OWN`             | `Search by name…`                                                           |
| `UI_PRESET_LEGEND_DEFAULT`         | `default`                                                                   |
| `UI_PRESET_LEGEND_FAVORITE`        | `favorite`                                                                  |
| `UI_PRESET_LEGEND_PUBLIC`          | `public`                                                                    |
| `UI_PRESET_LEGEND_DELETE`          | `delete`                                                                    |
| `UI_PRESET_NO_MATCH`               | `No presets match "{query}".`                                               |
| `UI_PRESET_OWNER_YOU`              | `you`                                                                       |
| `UI_PRESET_WILL_APPLY`             | `This preset will be applied`                                               |
| `UI_PRESET_CLICK_TO_APPLY`         | `Click to apply this preset on Save`                                        |
| `UI_PRESET_RENAME_PENDING`         | `Modified — click to keep editing`                                          |
| `UI_PRESET_CLICK_TO_RENAME`        | `Click to rename`                                                           |
| `UI_PRESET_FAVORITED`              | `Favorited — click to remove`                                               |
| `UI_PRESET_CLICK_TO_FAVORITE`      | `Click to add to favorites`                                                 |
| `UI_PRESET_DEFAULT`                | `Default — click to unpin`                                                  |
| `UI_PRESET_CLICK_TO_PIN`           | `Click to pin as default`                                                   |
| `UI_PRESET_PUBLIC`                 | `Public — click to make private`                                            |
| `UI_PRESET_PRIVATE`                | `Private — click to make public`                                            |
| `UI_PRESET_SHARED_PUBLIC`          | `Public preset shared with everyone`                                        |
| `UI_PRESET_MARKED_DELETE`          | `Marked for deletion — click to undo`                                       |
| `UI_PRESET_MARK_DELETE`            | `Mark for deletion (applied on Save)`                                       |
| `UI_PRESET_UNSAVED`                | `unsaved changes`                                                           |
| `UI_PRESET_SAVING`                 | `Saving…`                                                                   |
| `UI_PRESET_CHANGES_FAILED`         | `{count} changes could not be saved.`                                       |

## Workflows

| Code                        | English text                                                                 |
| --------------------------- | ---------------------------------------------------------------------------- |
| `UI_WF_STATUS_400`          | `The request was invalid. Please check your input and try again.`            |
| `UI_WF_STATUS_401`          | `You need to sign in to continue.`                                           |
| `UI_WF_STATUS_403`          | `You don't have permission to do that.`                                      |
| `UI_WF_STATUS_404`          | `We couldn't find what you're looking for.`                                  |
| `UI_WF_STATUS_408`          | `The request took too long. Please try again.`                               |
| `UI_WF_STATUS_409`          | `There's a conflict with the current state. Please refresh and try again.`   |
| `UI_WF_STATUS_410`          | `This session has expired. Please start over.`                               |
| `UI_WF_STATUS_422`          | `Some of the information you provided couldn't be processed.`                |
| `UI_WF_STATUS_423`          | `This account is temporarily locked. Please try again later.`                |
| `UI_WF_STATUS_429`          | `Too many requests. Please wait a moment and try again.`                     |
| `UI_WF_STATUS_500`          | `Something went wrong on our end. Please try again in a moment.`             |
| `UI_WF_STATUS_502`          | `We're having trouble reaching the server. Please try again shortly.`        |
| `UI_WF_STATUS_503`          | `The service is temporarily unavailable. Please try again in a few minutes.` |
| `UI_WF_STATUS_504`          | `The server took too long to respond. Please try again.`                     |
| `UI_WF_REQUEST_FAILED`      | `Something went wrong with that request. Please try again.`                  |
| `UI_WF_UNEXPECTED_RESPONSE` | `Unexpected response from the server.`                                       |
| `UI_WF_UNEXPECTED_FORMAT`   | `Unexpected response format`                                                 |
| `UI_WF_NETWORK_ERROR`       | `Network error`                                                              |
| `UI_WF_START_OVER`          | `Start over`                                                                 |
| `UI_WF_SENT`                | `A message has been sent. The link in it leads to the next step.`            |
| `UI_WF_WAITING`             | `There is nothing more to do here for now. This continues later.`            |
| `UI_WF_REDIRECTING`         | `Redirecting…`                                                               |
| `UI_WF_CONTINUING_IN`       | `Continuing in {seconds}…`                                                   |

## Sign-in components

| Code                           | English text                                          |
| ------------------------------ | ----------------------------------------------------- |
| `UI_AOOTH_COPY`                | `Copy`                                                |
| `UI_AOOTH_COPIED`              | `Copied`                                              |
| `UI_AOOTH_COPY_FAILED`         | `Copy failed — select and copy manually`              |
| `UI_AOOTH_QR_FAILED`           | `Failed to render QR code.`                           |
| `UI_AOOTH_OR`                  | `or`                                                  |
| `UI_AOOTH_PASSKEY_EXISTS`      | `This device already has a passkey for this account.` |
| `UI_AOOTH_PASSKEY_FAILED`      | `The passkey could not be used. Please try again.`    |
| `UI_AOOTH_PASSKEY_UNSUPPORTED` | `This browser does not support passkeys.`             |

<!-- /generated -->
