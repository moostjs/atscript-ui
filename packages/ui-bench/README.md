# @atscript/ui-bench

Private render-cost benchmark for `@atscript/vue-table` and `@atscript/vue-form`. A
client-only Vite app (the demo's UnoCSS + stylesheet wiring, real CSS) renders tables and
forms over a deterministic in-memory dataset — no server, no network — and a Node runner
drives it in Chromium through Playwright, repeatably, so two versions of the library can be
compared.

## Run

The library packages resolve through their built `dist/` folders; the runner does not rebuild
them. After changing library code, build every workspace package the bench imports first:

```bash
pnpm -F "@atscript/ui-bench^..." build   # or the repo build: pnpm build
```

Then, from the repo root:

```bash
pnpm -F @atscript/ui-bench bench --label baseline        # build the app, run every scenario
pnpm -F @atscript/ui-bench bench --label try --only window-mount,window-scroll
pnpm -F @atscript/ui-bench bench --compare baseline try  # delta table, no browser
pnpm -F @atscript/ui-bench bench:app                     # dev server for manual poking
```

Run one benchmark at a time, on a quiet machine: the runner records `os.loadavg()` and warns
when the 1-minute load is above 4.

| Flag                | Default     | Meaning                                                                     |
| ------------------- | ----------- | --------------------------------------------------------------------------- |
| `--label <name>`    | `run-<iso>` | Result name: `.results/<name>.json`                                         |
| `--only <a,b>`      | all         | Scenarios to run                                                            |
| `--warmup <n>`      | `2`         | Page loads per scenario that are run and thrown away                        |
| `--iterations <n>`  | `10`        | Measured page loads per scenario                                            |
| `--throttle <n>`    | `4`         | CDP CPU throttling rate                                                     |
| `--no-build`        |             | Reuse the existing `dist/` of the bench app                                 |
| `--compare <a> <b>` |             | Per-metric delta table of two results (file paths or labels in `.results/`) |

Every iteration is a fresh browser context and page (1280×800, CPU throttled), so each
measured mount is the page's first. The markdown table goes to stdout; the full results —
every sample, the per-component instance breakdown, the commit and dirty files, the load
average — go to `.results/<label>.json` (git-ignored).

`bench:app` serves the same app: `/` lists the scenarios, `/?s=<scenario>` mounts it, runs its
steps and logs the records the runner reads — unthrottled and not cross-origin isolated, so
the timings are not comparable with a runner result. In the console, `window.__bench` has
`mount()`, `run()`, `unmount()` and the live instance `counters`.

## Scenarios

| Scenario        | What is timed                                                                                                                                                                                                                  |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `window-mount`  | Mount of `AsTableRoot` + `AsWindowTable` (10,000 rows, `select="multi"`, row-actions column, `createDefaultCellTypes()`, full column menu) in a 600 px box, to the first data rows painted.                                    |
| `window-scroll` | After mount: 40 steps of 5 rows down, written to `state.topIndex` — the scrollbar's path, and what the wheel handler writes once per frame. Per step.                                                                          |
| `window-select` | After mount: 20 row clicks one by one (each toggles selection and moves the active row; a row below the window is scrolled in first, untimed), then ArrowDown ×40 on the row pool. Per step, reported as `select` and `arrow`. |
| `table-mount`   | Mount of `AsTableRoot` + paginated `AsTable`, 100 rows per page (all rendered: no `virtual-row-height`), same columns, multi-select, row actions.                                                                              |
| `table-page`    | After mount: next page ×10 through `state.pagination`, each until the new page's rows are in the DOM. Per step.                                                                                                                |
| `form-mount`    | Mount of `AsForm` over a ~40-field model: text, textarea, number, boolean, date, datetime, selects, a radio group, a nested object and an array of three objects.                                                              |
| `form-type`     | After mount: 20 characters typed into one text field (`keydown`, value + `input`, `keyup` per character). Per keystroke.                                                                                                       |

The table data: 10 columns (id, name, email, amount, an enum status, a boolean, a date, a
timestamp, an address object, a tag array) and five actions in `/meta` (four row-level, one
rows-level), so each row's actions cell is the dropdown menu. `pages()` slices the seeded
dataset and resolves at once; filters and sort are ignored.

## Metrics

| Metric                      | Meaning                                                                                                                                                                                 |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `mount → content in DOM`    | Mount call to the scenario's first content in the DOM (seen by a MutationObserver).                                                                                                     |
| `mount → painted`           | The same, then two animation frames: the content was styled, laid out and painted.                                                                                                      |
| `<step> → DOM`              | State change to Vue's DOM update (`nextTick`; for a page change, until the new rows are in). The JS cost of one interaction, not tied to frames.                                        |
| `<step> → painted`          | State change, `nextTick`, two animation frames. Moves in whole frames (~16.7 ms): a change shows only when it crosses a frame boundary.                                                 |
| CDP `*Duration`             | `Performance.getMetrics` deltas around a phase — the mount, or all the steps with their untimed setup — through the DOM settling after it, in ms of throttled main-thread time.         |
| instances alive after mount | Component instances alive once the mounted DOM settled, per component name (`as-*` are ours; reka-ui's count too). A global mixin counts them: `beforeCreate` up, `beforeUnmount` down. |
| instances created by mount  | Every instance the mount created, including those unmounted again before it settled.                                                                                                    |
| instances created in steps  | Instances created while the steps ran.                                                                                                                                                  |
| DOM nodes                   | Elements in the document, portals included.                                                                                                                                             |

Chrome's `ScriptDuration` counts the script a task starts but not the microtasks after it,
which is where Vue renders; `TaskOtherDuration` (task time not counted as script, layout or
style) carries that JS, plus paint and GC. For the JS cost of a step, read `→ DOM`. An
ArrowDown that moves the active row out of the window shifts the window one animation frame
later (the table batches it), so that shift is in `arrow → painted` and the CDP totals, not
in `arrow → DOM`.

The runner serves the app cross-origin isolated (COOP/COEP headers), so `performance.now()`
has 5 µs resolution, not 100 µs. Step timings pool every step of every measured iteration
(e.g. 10 × 40 = 400 samples); mount timings and CDP deltas have one sample per iteration.
Before reading a delta between two runs, compare two runs of the same code: their spread is
the noise floor.
