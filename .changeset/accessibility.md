---
"@stepperize/core": minor
"@stepperize/react": minor
"@stepperize/vue": minor
"@stepperize/svelte": minor
"@stepperize/solid": minor
"@stepperize/angular": minor
"@stepperize/lit": minor
---

Accessibility, in every binding and in `bindStepper`:

- **Manual activation.** In tabs, arrow keys, Home and End move focus between steps; Enter or Space selects the focused one. Moving to a step runs its guard and validation, so the keys no longer do it on their own, and a refused move no longer leaves keyboard users unable to reach the steps after it. This follows the APG's advice for tabs whose panels take time to show.
- **Each step's status is announced.** Every trigger is described by its step's `Description` and by its status: "Completed", "Not completed" or "Has errors". The texts are hidden elements inside the root that `aria-describedby` points at, after any ids of your own. Pass `messages` to the root (`options.messages` to `bindStepper`) to say them in your page's language.
- **`aria-current="step"` in tabs too**, alongside `aria-selected`, so the current step is announced as such whatever the pattern.
- **The tablist has a name.** It repeats the root's `aria-label`, or the same `aria-labelledby`. A name you give the list wins. A root without a name of its own is reported in development as SZ006.
- **Progress without triggers.** In a list without triggers, the current item has `aria-current="step"` and every item points at its status.
- **Descriptions are read once.** A `Description` inside an `Item` gets the id its trigger's `aria-describedby` points at; inside the trigger it is also `aria-hidden`, so it is no longer part of the trigger's name. A trigger only points at a description that is on the page. Angular gains a `stepperDescription` directive and Lit a `description(step)` directive for this; Angular's root also takes `aria-labelledby` as an input.
- **Inactive panels are `inert`** as well as `hidden`, so a style that shows them (a leave transition, a class) never makes their fields focusable.

`@stepperize/core/primitives` (for binding authors) adds `Messages`, `MESSAGES`, `statuses`, `statusIds`, `descriptionAttrs`, `descriptionId`, `statusId`, `joinIds` and `checkRoot`; `Ui` gains `triggers`, `label` and `labelledby`, and `itemAttrs` takes the `Ui` as a third argument.
