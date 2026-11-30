## Usage

```ts
import { ButtonRadio, ButtonRadioGroup } from '$lib/io/button-radio-group';
```

Button Radio Group picks one option from a small set, shown as joined buttons. Choosing an option only changes the value. Selecting a new option clears the previous one.

| Do                                                                                       | Don't                                                                                      |
| ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Use it to pick one of a few related options, such as a view mode or time range.          | Don't use it for actions that run on click. Use Button or Split Button.                    |
| Bind `value` on the group, and give every `ButtonRadio` a unique `value`.                | Don't use it for multiple selection. Only one option can be selected at a time.            |
| Give the group an `aria-label`, and give icon-only options an `aria-label` of their own. | Don't use it for navigation between pages. Use Segmented Control with `SegmentLink`.       |
| Set `colorScheme` and `size` on the group.                                               | Don't try to give one option its own color scheme or size. Every option matches the group. |

`colorScheme` is `secondary` or `tertiary`. Each option is a native radio input
inside a label, so arrow keys move the selection and the group submits with
forms under its `name`. The group generates a `name` when none is given.
`disabled` on the group disables every option; `disabled` on a `ButtonRadio`
disables just that option.
