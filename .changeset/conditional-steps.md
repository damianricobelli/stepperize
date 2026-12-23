---
"@stepperize/core": minor
"@stepperize/react": minor
"@stepperize/vue": minor
"@stepperize/svelte": minor
"@stepperize/solid": minor
"@stepperize/angular": minor
"@stepperize/lit": minor
---

Conditional steps, and a typed handle for each step.

- **`when`** leaves steps out of the flow: `when: { team: (data) => data.account?.type === "team" }`. Conditions read the data as it is typed, or anything outside the flow. A step that is left out is passed over by `next()` and `prev()`, refused by `goTo`, and never submitted; its data is kept. The step on screen stays until the person moves.
- **`stepper.path` and `stepper.position`**: the steps this person goes through, after `when` and the `next` branches already answered, and where they are in them.
- **`stepper.step(id)`**, with `useStep(id)` in React, Vue, Svelte and Solid and `injectStep(id)` in Angular: the data, `errors` by field, state and actions of one step, typed by its id. Its `next` is refused with the new reason `"inactive"` when another step is the current one, so it never writes into it.
- **`type<T>()`** types the data of a step without validating it.
- **Repeated step ids are a type error**, not only `SZ103` at run time.
- `useItem()` and its equivalents have `position` and `total`, in the path.

Fixed: a `linear` flow could finish without a step whose data was edited from a later one, or that a changed `next` answer led through. `next()` on the last step now goes to it, and `isLast` is `false` until it is complete.

What to check when you upgrade:

- `isFirst` and `progress` follow `path`. In a flow with `next` branches, `progress` reaches `1` on every ending.
- `Stepper.List` renders `path`: a step that an answer skipped is no longer listed, and the index it passes is the position in the path. Items you write yourself for such a step are hidden, in Angular, Lit and `bindStepper` too, and `aria-posinset` and `aria-setsize` count the path.
- An exhaustive `switch` over `Reason` needs a case for `"inactive"`.
- A snapshot you write by hand for a `linear` flow has to list the steps already done in `complete`; otherwise the flow returns to them before it finishes.
