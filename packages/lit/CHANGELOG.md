# @stepperize/lit

## 9.4.0

### Patch Changes

- Updated dependencies []:
  - @stepperize/core@9.4.0

## 9.3.0

### Minor Changes

- [#198](https://github.com/damianricobelli/stepperize/pull/198) [`4d06189`](https://github.com/damianricobelli/stepperize/commit/4d0618949968d4a1a7a50fec741a4d1697fad2c3) Thanks [@damianricobelli](https://github.com/damianricobelli)! - Conditional steps, and a typed handle for each step.
  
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

### Patch Changes

- Updated dependencies [[`4d06189`](https://github.com/damianricobelli/stepperize/commit/4d0618949968d4a1a7a50fec741a4d1697fad2c3)]:
  - @stepperize/core@9.3.0

## 9.2.0

### Minor Changes

- [#196](https://github.com/damianricobelli/stepperize/pull/196) [`9f0f376`](https://github.com/damianricobelli/stepperize/commit/9f0f376a42f9cbb96e47d2796600c4d2c4999cf5) Thanks [@damianricobelli](https://github.com/damianricobelli)! - Accessibility, in every binding and in `bindStepper`:
  
  - **Manual activation.** In tabs, arrow keys, Home and End move focus between steps; Enter or Space selects the focused one. Moving to a step runs its guard and validation, so the keys no longer do it on their own, and a refused move no longer leaves keyboard users unable to reach the steps after it. This follows the APG's advice for tabs whose panels take time to show.
  - **Each step's status is announced.** Every trigger is described by its step's `Description` and by its status: "Completed", "Not completed" or "Has errors". The texts are hidden elements inside the root that `aria-describedby` points at, after any ids of your own. Pass `messages` to the root (`options.messages` to `bindStepper`) to say them in your page's language.
  - **`aria-current="step"` in tabs too**, alongside `aria-selected`, so the current step is announced as such whatever the pattern.
  - **The tablist has a name.** It repeats the root's `aria-label`, or the same `aria-labelledby`. A name you give the list wins. A root without a name of its own is reported in development as SZ006.
  - **Progress without triggers.** In a list without triggers, the current item has `aria-current="step"` and every item points at its status.
  - **Descriptions are read once.** A `Description` inside an `Item` gets the id its trigger's `aria-describedby` points at; inside the trigger it is also `aria-hidden`, so it is no longer part of the trigger's name. A trigger only points at a description that is on the page. Angular gains a `stepperDescription` directive and Lit a `description(step)` directive for this; Angular's root also takes `aria-labelledby` as an input.
  - **Inactive panels are `inert`** as well as `hidden`, so a style that shows them (a leave transition, a class) never makes their fields focusable.
  
  `@stepperize/core/primitives` (for binding authors) adds `Messages`, `MESSAGES`, `statuses`, `statusIds`, `descriptionAttrs`, `descriptionId`, `statusId`, `joinIds` and `checkRoot`; `Ui` gains `triggers`, `label` and `labelledby`, and `itemAttrs` takes the `Ui` as a third argument.

### Patch Changes

- Updated dependencies [[`9f0f376`](https://github.com/damianricobelli/stepperize/commit/9f0f376a42f9cbb96e47d2796600c4d2c4999cf5), [`e88c53e`](https://github.com/damianricobelli/stepperize/commit/e88c53e6021734e44663368c5ac30a299cc59e83)]:
  - @stepperize/core@9.2.0

## 9.1.0

### Minor Changes

- [#186](https://github.com/damianricobelli/stepperize/pull/186) [`7e8d7fe`](https://github.com/damianricobelli/stepperize/commit/7e8d7fe6434fe971264eb82571ecb3e7c6e54e7c) Thanks [@damianricobelli](https://github.com/damianricobelli)! - Add `@stepperize/lit`, the Lit binding.
  
  `defineStepper(steps, options)` returns `controller(host, source)`: a `ReactiveController` that updates the host whenever the flow changes and stops when the host is disconnected. The source is options for a flow the host owns, or a flow to follow; either can be a function, read once before every render, so callbacks and `step` follow the element's properties (a move `step` causes is in the same render) and a followed flow can arrive late or change, as one from `@lit/context` does. `destroy()` ends a controller, and the flow it owns.
  
  The controller also carries the accessible primitives as element directives (`root`, `list`, `item`, `trigger`, `indicator`, `content`, `prev`, `next`) that put roles, ids, `data-*` attributes and handlers on the elements of your own template, in shadow or light DOM, with step ids typed by the definition. They never remove an attribute they did not set: your `role`, name and `tabindex` win on the structure, your `type` on buttons, and your `disabled` and `hidden` add to the flow's. Parts rendered later (`until`, a child component in its own shadow root) are painted as soon as their template is in place. `at(id)` returns a step's state with the step typed by its id. `@stepperize/lit/headless` is the controller without the directives.

### Patch Changes

- Updated dependencies [[`796b429`](https://github.com/damianricobelli/stepperize/commit/796b429ccfd78e0485ee9736a5c20872f66c9b50), [`0b64c52`](https://github.com/damianricobelli/stepperize/commit/0b64c5239974db080dead149a1a72120943f6cda), [`81e5774`](https://github.com/damianricobelli/stepperize/commit/81e57740c4a4b0e206c44bf75c230ba6b2a35a41)]:
  - @stepperize/core@9.1.0
