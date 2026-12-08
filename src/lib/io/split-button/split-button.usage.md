## Usage

```ts
import {
  SplitButton,
  SplitButtonButton,
  SplitButtonLink,
} from '$lib/io/split-button';
```

Split Button joins buttons into one control, most often a main action and a trigger for a menu of related actions.

| Do                                                                                                                           | Don't                                                                                                        |
| ---------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Use `SplitButtonButton` and `SplitButtonLink` for the joined buttons. They take the split button's `colorScheme` and `size`. | Don't put plain `Button`s in the row to be joined. They won't match the split button's color scheme or size. |
| Make the first button the most common action, and put related actions in the menu.                                           | Don't use it for unrelated actions. Show those as separate buttons.                                          |
| Give an icon-only trigger an `aria-label` that names the menu, such as "More create options".                                | Don't use it to pick one option from a set. Use Segmented Control.                                           |
| Set `colorScheme` and `size` on the split button.                                                                            | Don't try to give one segment its own color scheme or size. Every segment matches the split button.          |

`colorScheme` is `primary`, `secondary`, or `tertiary`. The split button renders
with `role="group"`. Add an `aria-label` when its buttons form a named set.
Buttons inside a menu are unaffected by the split button's color scheme and
size.
