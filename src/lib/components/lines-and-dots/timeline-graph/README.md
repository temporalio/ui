# Timeline graph

The event timeline shown on the run page, on the Workflow Execution Chain page, and as a read-only child workflow timeline inside event details. It can show one Run or a contiguous range of Runs on one time axis.

## Layers

Each layer imports only from the layers above it, plus the shared `constants.ts` and `primitives.ts`. Code outside this folder imports from `index.ts`.

```
rows/      TimelineRun        timeline-run.ts             one Run's events and load status (a port)
              │
           TimelineRow        timeline-row.ts             a row with a Run-qualified RowId
              │
           Row pipeline       timeline-rows.ts            pure: filter, partition, combine Runs
                              group-spans.ts              each group's parsed times
              │
           TimelineSource     timeline-source.svelte.ts   reactive shell over the pipeline
              │
scale/     Timeline / Scale   timeline.svelte.ts, timeline-scale.svelte.ts   time → x, from the source's group spans
              │
layout/    TimelineLayout     timeline-layout.ts          pure: rows and the space between them → y, height, visible rows
              │
axis/      Axis               timeline-axis.svelte, workflow-row.svelte, run-segments.ts   the time axis and each Run's header row
              │
(top)      Components         timeline-graph.svelte and its rows
```

- **`TimelineRun`** is the only thing the timeline knows about a Run. `createControllerTimelineRun` adapts a `WorkflowHistoryController`; `createLoadedTimelineRun` adapts events fetched all at once. Create an adapter once per Run and keep it: the source caches that Run's rows against the adapter object.
- **`TimelineRow`** is either a `GroupRow` (an Event lifecycle group) or an `EventGroupRow` (an Event group header). Event IDs restart at 1 in every Run, so rows are identified by `RowId` (`<runId>:<groupId>`), never by a group's own ID. Only `rowId()` makes a `RowId`.
- **The row pipeline** builds each Run's rows separately, then `combineRunRows` joins them in on-screen order, so index 0 is the top row in both sorts. Each Run is a section: its pending rows first, then the rest. Ascending keeps Run and event order; descending walks the Runs newest first and each Run's rows backwards. `getRunSections` gives each Run's section: the index of its header and, while the Run isn't loaded, its loading gap. A Run whose rows are all filtered out has no section, unless no Run has rows. Sort is decided only in `combineRunRows` and `getRunSections`; each Run's own rows don't depend on it. A selected event group's lifecycle rows are kept apart from its Run's rows, and `combineRunRows` puts them directly below its header. Each step goes through `memoizeLast` (`rows/memoize-last.ts`), so a Run whose events and filters haven't changed hands back the same arrays and rows. Only the Run that received events is rebuilt. The builder also parses each Run's group times into `GroupSpan`s for the time scale, cached the same way.
- **`TimelineSource`** holds no state of its own. It reads its Runs, filters and event-group selection through getters and exposes rows, group spans (every Run's, in Run order), Run sections (with a gap for each Run still loading or failed), the selected event group's header and bottom row indexes, combined status, and `runOf` / `materializeGroup` for routing a row back to its Run.
- **`Timeline`** splits the axis into active and idle segments from the group spans. Idle time never crosses a Run's close or the next Run's start, so each Run's idle time collapses on its own and a Run boundary always falls on a segment edge.
- **`TimelineLayout`** is built fresh from the row count, Run sections, open panel and selected event group, and answers every row-geometry question: each row's y, where each Run's skeleton block or error row sits, where the panel and the event-group outline go, the total height, and which rows a visible band needs mounted. It answers where each Run's header row goes and, in a range of more than one Run, the shaded heading with its Run ID above it. It lays everything out as one list of items in on-screen order: ranges of consecutive rows and the space between them (a Run header, a loading gap, the panel, the event-group header and footer). At a shared index, space that belongs to the row above (the panel, the event-group header and footer) comes before a Run's header and gap, and those keep the order of the sections, so a gap that closes one Run's section comes before the next Run's header. Each item sits directly below the one before it, and the visible rows are found with a binary search on the items' tops. It doesn't know the sort: a higher index is always further down. The panel and header heights are measured in the DOM by `TimelineGraph`, which also keeps the scroll sampling, the row pool and the rendering.

## Who owns what

| State | Owner | Lives until |
| --- | --- | --- |
| Sort, event type and status filters, `?groups=` | URL | Navigation |
| Run range, Live mode | Chain page | Page unmount |
| Whether event groups are shown | User preference, passed in by the page. `WorkflowTimeline` shows them by default when any Run has user-defined event groups | User toggles it |
| A Run's events and load status | `WorkflowHistoryController` | Controller disposal |
| Selected event group | `WorkflowTimeline`, read by `TimelineSource` through a getter | Selection change, or the group leaves the rows |
| Open row (details panel) | `WorkflowTimeline`, bound into `TimelineGraph` as `activeRowId` | Row closed, navigation, or event groups toggled |
| Collapsed idle segments | `Timeline` | Timeline unmount |

## Rules

- Compare rows and groups by `RowId` or by reference, never by a group's `id`.
- Values passed into a memoized step are compared by identity. Pass arrays that keep their identity while unchanged: the buffer's cached arrays, store values, or arrays derived from a stable string.
- Keep logic in the pure layers. Components wire values together and render.
