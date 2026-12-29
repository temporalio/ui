## Usage

```ts
import { RoundnessGroup } from '$lib/io/roundness-group';
```

Roundness Group joins adjoining segments into one shape by rounding only the outer corners and merging the borders between them. It is a building block for other components, such as the segmented labels in Badge, Badge Count, and Tag, rather than something users see on its own.

| Do                                                                                                                | Don't                                                                                                        |
| ----------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Use it when building a component whose segments should read as one shape, such as a label with an attached value. | Don't use it to lay out unrelated items. Segments should belong together, or the shared shape is misleading. |
| Put segments directly inside the group, so it can find the first and last segment.                                | Don't wrap segments in extra elements. The group only shapes its direct children.                            |
| Keep colors and border widths on the elements that own each segment's shape.                                      | Don't set rounded corners on the segments yourself. Let `roundness` control the outer corners.               |
| Use an existing component, such as Badge or Tag, before building a new segmented one.                             | Don't give the group its own border. Borders belong to the segments, and `innerBorderHandling` merges them.  |

`class="inline-flex"` arranges segments side by side. `roundness` controls the
outer corners.

`innerBorderHandling="collapse"` removes right borders between segments.
`none` leaves borders alone.
