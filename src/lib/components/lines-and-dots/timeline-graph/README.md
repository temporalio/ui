# Timeline graph

The event timeline for one Run or a contiguous range of Runs, on one time axis. Used on the run page, the Workflow Execution Chain page, and inside event details for child workflows.

## Layers

Each layer imports only from the layers above it, plus `constants.ts` and `primitives.ts`. Code outside this folder imports from `index.ts`.

```
rows/     TimelineRun → TimelineRow → row pipeline (timeline-rows.ts) → TimelineSource
scale/    Timeline, TimelineScale       time → x
layout/   TimelineLayout                rows and the space between them → y
axis/     time axis and each Run's header row
(top)     timeline-graph.svelte and its rows
```

- `TimelineRun` is all the timeline knows about a Run. Create one adapter per Run and keep it: rows are cached against it.
- Each Run's rows are built separately and memoized; `combineRunRows` joins them in on-screen order, so index 0 is always the top row.
- `TimelineLayout` doesn't know the sort: a higher index is always further down.

## Who owns what

| State | Owner |
| --- | --- |
| Sort, filters, `?groups=` | URL |
| Run range, Live mode | Chain page |
| A Run's events and load status | `WorkflowHistoryController` |
| Selected event group, open row | `WorkflowTimeline` |
| Collapsed idle segments | `Timeline` |

## Rules

- Identify rows by `RowId` or by reference, never by a group's `id`: event IDs restart in every Run.
- Memoized steps compare arguments by identity. Pass arrays that keep their identity while unchanged.
- Keep logic in the pure layers. Components wire values together and render.
