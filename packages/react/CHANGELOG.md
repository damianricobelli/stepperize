# @stepperize/react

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

### Patch Changes

- [#186](https://github.com/damianricobelli/stepperize/pull/186) [`81e5774`](https://github.com/damianricobelli/stepperize/commit/81e57740c4a4b0e206c44bf75c230ba6b2a35a41) Thanks [@damianricobelli](https://github.com/damianricobelli)! - Every package now shares one version: `@stepperize/core` and every binding are released together, so `@stepperize/vue@9.1.0` goes with `@stepperize/react@9.1.0` and the v9 documentation.
  
  `@stepperize/core`:
  
  - The stepper exposes `isLinear`, so code that follows a flow owned elsewhere knows its navigation policy.
  - A move cancelled by `reset()`, `restore()` or `destroy()` resolves with `reason: "cancelled"` even when what it was waiting on rejects, as a `fetch` aborted through the guard's `signal` does. It used to reject with `AbortError`.
  - Step ids are percent-encoded where they appear inside DOM ids, so a step id with a space no longer breaks `aria-controls` and `aria-labelledby`.
  - Arrow keys pressed with Alt, Ctrl or Meta are left to the browser, and a tab the application disabled is skipped instead of becoming the current step.
  - The live region is styled property by property, which a strict Content Security Policy allows.
  - Focus left in the panel of another step, during a leave transition, moves to the new panel.
  
  `@stepperize/react`: the published types no longer declare `createStepper` and other core values as exports of `@stepperize/react`, which type-checked and then failed at run time.
  
  Every binding, including React:
  
  - Errors from Next, Prev, a trigger or the arrow keys are reported with `reportError` (the platform's path for errors thrown in event listeners, falling back to `console.error`) instead of being swallowed. A rejecting `onFinish` or a throwing guard now shows up in the console and in error trackers, and the button works again.
  - `Content` with a step id that is not in the definition throws SZ102 in every binding, as the other parts already did. React's `Stepper.Content` used to render nothing.
- Updated dependencies [[`796b429`](https://github.com/damianricobelli/stepperize/commit/796b429ccfd78e0485ee9736a5c20872f66c9b50), [`0b64c52`](https://github.com/damianricobelli/stepperize/commit/0b64c5239974db080dead149a1a72120943f6cda), [`81e5774`](https://github.com/damianricobelli/stepperize/commit/81e57740c4a4b0e206c44bf75c230ba6b2a35a41)]:
  - @stepperize/core@9.1.0

## 9.0.0

### Major Changes

- [#184](https://github.com/damianricobelli/stepperize/pull/184) [`33f9a37`](https://github.com/damianricobelli/stepperize/commit/33f9a374a90664b6bdc9ad41847da056de08123a) Thanks [@damianricobelli](https://github.com/damianricobelli)! - A smaller API on a framework-free core.
  
  - **One state machine, with or without React.** `@stepperize/core` now holds the whole flow (`createStepper`). `definition.create()` runs it in tests, servers and agents; `useStepper()` and `Stepper.Root` are thin bindings over it.
  - **`next()` validates.** It saves the data you pass, checks it against the step's schema, completes the step and moves on. On the last step it finishes the flow (`onFinish`, `to: null`). No guard to write for validation. `validate(id?)` checks a step without moving.
  - **Input and output are separate.** `data` holds every step as it was typed; `output` holds what each complete step's schema produced, with transforms and defaults applied. `onFinish(output, data)` receives both.
  - **Finishing happens once.** `isFinished` says the flow is done, and a second `next()` is refused with `"finished"` instead of submitting twice. Return a promise from `onFinish` and the flow stays pending until it settles; if it rejects, the user can try again.
  - **Completion follows the data.** Editing a complete step makes it pending again; in a `linear` flow so are the steps completed after it, so none is skipped.
  - **Declarative branching.** `next: { account: (data) => (data.type === "team" ? "team" : "payment") }`, typed from each step's schema. `prev()` returns along the path taken. A `null` entry ends the flow at that step, so a flow can have more than one ending. Branches also receive the data of every step, for decisions that depend on an earlier answer.
  - **One state per step**: `pending`, `current` or `complete`, plus `issues(id)`. Replaces `status()`, `isComplete()` and `setComplete()`.
  - **Snapshots instead of controlled props.** `snapshot()`, `restore()`, the `snapshot` option and a single `onChange` replace `data`/`completed`, their defaults and their callbacks.
  - **The URL in one option.** `step` makes the flow follow an outside value. `linear` and the guard still apply, so a deep link cannot skip validation; when the flow cannot follow, `onInvalidStep` reports where it really is. Replaces `step` + `onStepChange`.
  - **`isLast` knows about branches**: it is `true` when `next()` would finish the flow.
  - **Selectors can return objects.** `useStepperContext((s) => ({ ... }))` no longer needs an `isEqual` argument to be safe.
  - **Automatic ARIA pattern.** A `linear` flow renders an ordered list of steps with `aria-current="step"`; a free flow renders tabs.
  - **Fewer primitives**: `Root`, `List`, `Item`, `Trigger`, `Title`, `Description`, `Indicator`, `Content`, `Prev`, `Next`. `Stepper.List` takes a function child instead of `Stepper.Items`; `Title` and `Description` are always a `span`; `Actions` and `Separator` are gone.
  - **Smaller**: 5.2 kB with primitives (was 5.4) and 2.6 kB for the hooks only (was 3.6), min + gzip.
  
  Removed from the instance: `id`, `count`, `completed`, `canPrev`, `canNext`, `is`, `status`, `isComplete`, `setComplete` and the `data.*` methods (use `data`, `setData`, `current`, `index` and `state`). Removed entries and helpers: `@stepperize/react/primitives`, `definition.get`, `at`, `parseStep`, `validate`, and the utilities exported by `@stepperize/core`.

### Patch Changes

- Updated dependencies [[`33f9a37`](https://github.com/damianricobelli/stepperize/commit/33f9a374a90664b6bdc9ad41847da056de08123a)]:
  - @stepperize/core@5.0.0

## 8.0.1

### Patch Changes

- [#177](https://github.com/damianricobelli/stepperize/pull/177) [`85b3760`](https://github.com/damianricobelli/stepperize/commit/85b3760cd48e0f7034c7d108e7f11a1c7843af17) Thanks [@damianricobelli](https://github.com/damianricobelli)! - Export the `UniqueStepIds` type from the main and headless entries so declaration bundlers can reference the `defineStepper` parameter type.

## 8.0.0

### Major Changes

- [#174](https://github.com/damianricobelli/stepperize/pull/174) [`47fe95d`](https://github.com/damianricobelli/stepperize/commit/47fe95d99890918214079d72d7c992f2ab44d2d3) Thanks [@damianricobelli](https://github.com/damianricobelli)! - Release Stepperize v8 with explicit state ownership, selector subscriptions and reliable navigation.
  
  ### Breaking changes
  
  - `useStepper()` always creates an independent local instance. Replace shared consumers with `useStepperContext(selector?, isEqual?)` under the matching `Provider` or `Stepper.Root`.
  - Navigation returns `NavigationResult` instead of a boolean. Check `result.accepted`; rejected requests expose `guard`, `policy`, `pending`, `boundary`, `same-step`, `invalid-step` or `cancelled` as their reason.
  - `goTo()` respects linear navigation policy. Pass `bypassPolicy: true` for intentional branches; guards still run.
  - `reset()` restores the mount-time step, data and completion. Use `keepData` and `keepCompleted` to preserve either value.
  - React 18 or 19 is required. `createStepperPrimitives` is internal; use the primitives returned by `defineStepper()`.
  - Update the shared core types for navigation results, reset options, policy bypass and cancellable step-change contexts.
  
  ### Added
  
  - Add `@stepperize/react/headless` for hooks, Provider and state management without UI primitives.
  - Support atomic source-step data and completion when navigation is accepted through `next(options)`, `prev(options)` and `goTo(id, options)`.
  - Add `defaultCompleted`, typed functional `data.update` and typed step data in `match` handlers.
  - Add selector equality, isolated nested scopes and cancellation through `context.signal`.
  - Add `Content forceMount`, explicit completion attributes and instance-scoped accessible IDs.
  
  ### Fixed and improved
  
  - Prevent duplicate navigation, lost compound writes and stale async transitions after cancellation or unmount.
  - Keep controlled state and callbacks current in child effects, cache selector snapshots and preserve abandoned-render isolation.
  - Fix trigger button defaults inside forms and inherited orientation.
  - Cache immutable step indexes, reuse unchanged snapshots and helpers, and reduce unnecessary subscriber renders.
  - Add 21 reproducible production React browser benchmarks with raw samples, source hashes and documented regressions.
  
  ### Documentation and validation
  
  - Preserve the v7 documentation and add v8 API references, migration guidance, navigation failure reasons and interactive examples.
  - Update form integrations, registry blocks, version navigation, search and AI-readable documentation.
  - Run React and interactive example tests in Chromium, with React 18/19 compatibility jobs and public export, SSR and headless bundle checks.
  
  See the [v8 migration guide](https://stepperize.com/docs/v8/migration/v8) for upgrade examples.

### Patch Changes

- Updated dependencies [[`47fe95d`](https://github.com/damianricobelli/stepperize/commit/47fe95d99890918214079d72d7c992f2ab44d2d3)]:
  - @stepperize/core@4.0.0

## 7.0.0

### Major Changes

- [#172](https://github.com/damianricobelli/stepperize/pull/172) [`dcdd284`](https://github.com/damianricobelli/stepperize/commit/dcdd2847422d7a388b71f7a431ad17c64e0035da) Thanks [@damianricobelli](https://github.com/damianricobelli)! - breaking(v7): release Stepperize v7

### Patch Changes

- Updated dependencies [[`dcdd284`](https://github.com/damianricobelli/stepperize/commit/dcdd2847422d7a388b71f7a431ad17c64e0035da)]:
  - @stepperize/core@3.0.0

## 6.1.0

### Minor Changes

- [#167](https://github.com/damianricobelli/stepperize/pull/167) [`bcda7f3`](https://github.com/damianricobelli/stepperize/commit/bcda7f3c683a67320c13cbfec1faf2fdbd455e87) Thanks [@damianricobelli](https://github.com/damianricobelli)! - feat: enhance stepper lifecycle with multiple callbacks and metadata

### Patch Changes

- Updated dependencies [[`bcda7f3`](https://github.com/damianricobelli/stepperize/commit/bcda7f3c683a67320c13cbfec1faf2fdbd455e87)]:
  - @stepperize/core@2.1.0

## 6.0.1

### Patch Changes

- [#168](https://github.com/damianricobelli/stepperize/pull/168) [`267b328`](https://github.com/damianricobelli/stepperize/commit/267b328e7b1839d805b63e14940389e275e9adad) Thanks [@damianricobelli](https://github.com/damianricobelli)! - docs: update documentation and code examples for stepper integration

## 6.0.0

### Major Changes

- [#165](https://github.com/damianricobelli/stepperize/pull/165) [`515a9e5`](https://github.com/damianricobelli/stepperize/commit/515a9e528cdede71851860b125f9bf12a1fe1663) Thanks [@damianricobelli](https://github.com/damianricobelli)! - Stepperize v6

### Patch Changes

- Updated dependencies [[`515a9e5`](https://github.com/damianricobelli/stepperize/commit/515a9e528cdede71851860b125f9bf12a1fe1663)]:
  - @stepperize/core@2.0.0

## 5.1.9

### Patch Changes

- [#151](https://github.com/damianricobelli/stepperize/pull/151) [`ec569ac`](https://github.com/damianricobelli/stepperize/commit/ec569ac0a0b7674d855377d7cbb6a067618ce40c) Thanks [@damianricobelli](https://github.com/damianricobelli)! - Add schema examples

## 5.1.8

### Patch Changes

- [#147](https://github.com/damianricobelli/stepperize/pull/147) [`9c01f9e`](https://github.com/damianricobelli/stepperize/commit/9c01f9ebe38fea2ea69bf7216977327503945a81) Thanks [@damianricobelli](https://github.com/damianricobelli)! - chore: add tests for core and react packages

- Updated dependencies [[`9c01f9e`](https://github.com/damianricobelli/stepperize/commit/9c01f9ebe38fea2ea69bf7216977327503945a81)]:
  - @stepperize/core@1.2.7

## 5.1.7

### Patch Changes

- [#140](https://github.com/damianricobelli/stepperize/pull/140) [`df6fe81`](https://github.com/damianricobelli/stepperize/commit/df6fe81274ce618cb28469c23db73a8f376b542a) Thanks [@damianricobelli](https://github.com/damianricobelli)! - chore: update package versions and fix icon component props

## 5.1.6

### Patch Changes

- [#131](https://github.com/damianricobelli/stepperize/pull/131) [`095f052`](https://github.com/damianricobelli/stepperize/commit/095f0525140b239f149478c548ea3f534ec014f2) Thanks [@damianricobelli](https://github.com/damianricobelli)! - core: fix match issue

- Updated dependencies [[`095f052`](https://github.com/damianricobelli/stepperize/commit/095f0525140b239f149478c548ea3f534ec014f2)]:
  - @stepperize/core@1.2.6

## 5.1.5

### Patch Changes

- [`5fdf934`](https://github.com/damianricobelli/stepperize/commit/5fdf9344f38a8673220adbc57f8ea55489883563) Thanks [@damianricobelli](https://github.com/damianricobelli)! - Add main entry point

- Updated dependencies [[`5fdf934`](https://github.com/damianricobelli/stepperize/commit/5fdf9344f38a8673220adbc57f8ea55489883563)]:
  - @stepperize/core@1.2.5

## 5.1.4

### Patch Changes

- [#119](https://github.com/damianricobelli/stepperize/pull/119) [`921bb62`](https://github.com/damianricobelli/stepperize/commit/921bb6297a0f370fbe5cbf4689b5a698207ee62c) Thanks [@longzheng](https://github.com/longzheng)! - Update package.json `types` to match filename

- Updated dependencies [[`921bb62`](https://github.com/damianricobelli/stepperize/commit/921bb6297a0f370fbe5cbf4689b5a698207ee62c)]:
  - @stepperize/core@1.2.4

## 5.1.3

### Patch Changes

- [#115](https://github.com/damianricobelli/stepperize/pull/115) [`a51614f`](https://github.com/damianricobelli/stepperize/commit/a51614f802b5d0f9e1a0d4936166d3d56b01692b) Thanks [@damianricobelli](https://github.com/damianricobelli)! - fix: peer deps

- Updated dependencies [[`a51614f`](https://github.com/damianricobelli/stepperize/commit/a51614f802b5d0f9e1a0d4936166d3d56b01692b)]:
  - @stepperize/core@1.2.3

## 5.1.2

### Patch Changes

- [#113](https://github.com/damianricobelli/stepperize/pull/113) [`788ee09`](https://github.com/damianricobelli/stepperize/commit/788ee0956b3dda7965f37e1483b29b2c7a9b8fc4) Thanks [@damianricobelli](https://github.com/damianricobelli)! - feat: add solid js support, improve package configurations and fix match method

- Updated dependencies [[`788ee09`](https://github.com/damianricobelli/stepperize/commit/788ee0956b3dda7965f37e1483b29b2c7a9b8fc4)]:
  - @stepperize/core@1.2.2

## 5.1.1

### Patch Changes

- [#111](https://github.com/damianricobelli/stepperize/pull/111) [`5acc49b`](https://github.com/damianricobelli/stepperize/commit/5acc49b4387d38d3cf0d8c7d192f36ae44860f66) Thanks [@damianricobelli](https://github.com/damianricobelli)! - Update docs

- Updated dependencies [[`5acc49b`](https://github.com/damianricobelli/stepperize/commit/5acc49b4387d38d3cf0d8c7d192f36ae44860f66)]:
  - @stepperize/core@1.2.1

## 5.1.0

### Minor Changes

- [#107](https://github.com/damianricobelli/stepperize/pull/107) [`8360286`](https://github.com/damianricobelli/stepperize/commit/83602861e8b21ef7c9943356ed93e37044e5b145) Thanks [@damianricobelli](https://github.com/damianricobelli)! - Add before and after go to feature

### Patch Changes

- Updated dependencies [[`8360286`](https://github.com/damianricobelli/stepperize/commit/83602861e8b21ef7c9943356ed93e37044e5b145)]:
  - @stepperize/core@1.2.0

## 5.0.1

### Patch Changes

- [#104](https://github.com/damianricobelli/stepperize/pull/104) [`d014e9e`](https://github.com/damianricobelli/stepperize/commit/d014e9e8d73c6ae658d897bd47740ee636d8c3d1) Thanks [@damianricobelli](https://github.com/damianricobelli)! - feat: export types

## 5.0.0

### Major Changes

- [#101](https://github.com/damianricobelli/stepperize/pull/101) [`ac936a5`](https://github.com/damianricobelli/stepperize/commit/ac936a5eecfc3eed959ce83ab45045868ed2e197) Thanks [@damianricobelli](https://github.com/damianricobelli)! - stepperize/react v5

### Patch Changes

- Updated dependencies [[`ac936a5`](https://github.com/damianricobelli/stepperize/commit/ac936a5eecfc3eed959ce83ab45045868ed2e197)]:
  - @stepperize/core@1.1.1

## 4.2.0

### Minor Changes

- [#98](https://github.com/damianricobelli/stepperize/pull/98) [`086e074`](https://github.com/damianricobelli/stepperize/commit/086e074ad39c731229910daa26e6ed099ddb923a) Thanks [@damianricobelli](https://github.com/damianricobelli)! - feat: new before/next functions

### Patch Changes

- Updated dependencies [[`086e074`](https://github.com/damianricobelli/stepperize/commit/086e074ad39c731229910daa26e6ed099ddb923a)]:
  - @stepperize/core@1.1.0

## 4.1.3

### Patch Changes

- [#94](https://github.com/damianricobelli/stepperize/pull/94) [`1fa5efb`](https://github.com/damianricobelli/stepperize/commit/1fa5efb5f54a453dd535fb7c5c86a1375a90ed34) Thanks [@damianricobelli](https://github.com/damianricobelli)! - chore: update package json

## 4.1.2

### Patch Changes

- Updated dependencies [[`46591cc`](https://github.com/damianricobelli/stepperize/commit/46591cc7aabf6d2730cf8296166792a4c33c2d2b)]:
  - @stepperize/core@1.0.0

## 4.1.1

### Patch Changes

- [#29](https://github.com/damianricobelli/stepperize/pull/29) [`f1ce841`](https://github.com/damianricobelli/stepperize/commit/f1ce841411844be787339e269de1a9003ebe715b) Thanks [@alexzhang1030](https://github.com/alexzhang1030)! - refactor: use @stepprize/core

- [#85](https://github.com/damianricobelli/stepperize/pull/85) [`752f9a6`](https://github.com/damianricobelli/stepperize/commit/752f9a6907cc5e7e623a66350c82eeba9559fea7) Thanks [@damianricobelli](https://github.com/damianricobelli)! - chore: lint and fix ci

- Updated dependencies [[`f1ce841`](https://github.com/damianricobelli/stepperize/commit/f1ce841411844be787339e269de1a9003ebe715b), [`752f9a6`](https://github.com/damianricobelli/stepperize/commit/752f9a6907cc5e7e623a66350c82eeba9559fea7)]:
  - @stepperize/core@1.0.0

## 4.1.0

### Minor Changes

- [#83](https://github.com/damianricobelli/stepperize/pull/83) [`913bc75`](https://github.com/damianricobelli/stepperize/commit/913bc75e9b7cfa8e3b0a969ff5073a20f7deb798) Thanks [@damianricobelli](https://github.com/damianricobelli)! - Improve docs and add utils feature

## 4.0.1

### Patch Changes

- [#80](https://github.com/damianricobelli/stepperize/pull/80) [`e0f5de7`](https://github.com/damianricobelli/stepperize/commit/e0f5de733f9f42527e62cdb35f8e6ca42063b187) Thanks [@damianricobelli](https://github.com/damianricobelli)! - chore: update all packages deps and upgrade docs to latest fumadocs version

## 4.0.0

### Major Changes

- [#78](https://github.com/damianricobelli/stepperize/pull/78) [`d59a33d`](https://github.com/damianricobelli/stepperize/commit/d59a33d4dcddb9cce66e2c76cc06df222e4bd08b) Thanks [@ericklugoj](https://github.com/ericklugoj)! - Fix react version to work with v19

## 3.1.1

### Patch Changes

- [#69](https://github.com/damianricobelli/stepperize/pull/69) [`c40fd92`](https://github.com/damianricobelli/stepperize/commit/c40fd92e37ff4e743b11263e50560d97c52bf88e) Thanks [@damianricobelli](https://github.com/damianricobelli)! - chore: docs minnor fixes

## 3.1.0

### Minor Changes

- [#53](https://github.com/damianricobelli/stepperize/pull/53) [`a43dd56`](https://github.com/damianricobelli/stepperize/commit/a43dd562af00430f96975b881ca0afb7d5c1500b) Thanks [@damianricobelli](https://github.com/damianricobelli)! - docs: improve docs with fumadocs and add examples with Stackblitz
  react: add index to current value and new match method

### Patch Changes

- [#53](https://github.com/damianricobelli/stepperize/pull/53) [`2b821cf`](https://github.com/damianricobelli/stepperize/commit/2b821cf557589d5db47f6b92ebfecd9b6391343b) Thanks [@damianricobelli](https://github.com/damianricobelli)! - docs, react: add examples and index to current step

## 3.0.1

### Patch Changes

- [#51](https://github.com/damianricobelli/stepperize/pull/51) [`1577bfe`](https://github.com/damianricobelli/stepperize/commit/1577bfeb3560e57b2d029d6b41e9ce592600f398) Thanks [@damianricobelli](https://github.com/damianricobelli)! - chore: update README.md

## 3.0.0

### Major Changes

- [#49](https://github.com/damianricobelli/stepperize/pull/49) [`c5d2a2f`](https://github.com/damianricobelli/stepperize/commit/c5d2a2fdf84e0a4a22b44560d4cbd074c1141859) Thanks [@damianricobelli](https://github.com/damianricobelli)! - feature: v3

## 2.0.0

### Major Changes

- [#35](https://github.com/damianricobelli/stepperize/pull/35) [`f8b7778`](https://github.com/damianricobelli/stepperize/commit/f8b77782a2a88ef1da46b2074eee0a04342f0624) Thanks [@jonathantneal](https://github.com/jonathantneal)! - Rewire API for maximum extendability

## 1.1.1

### Patch Changes

- [#32](https://github.com/damianricobelli/stepperize/pull/32) [`fb53b24`](https://github.com/damianricobelli/stepperize/commit/fb53b2402faecdb00629254d880dd4c562258360) Thanks [@damianricobelli](https://github.com/damianricobelli)! - feat: allow to handle promises with callbacks

## 1.1.0

### Minor Changes

- [#30](https://github.com/damianricobelli/stepperize/pull/30) [`dd79f49`](https://github.com/damianricobelli/stepperize/commit/dd79f4906bcf6ba8c8a0f0853d9be6cbfd9d9e8a) Thanks [@damianricobelli](https://github.com/damianricobelli)! - feature: add callbacks

## 1.0.3

### Patch Changes

- [#26](https://github.com/damianricobelli/stepperize/pull/26) [`bf9694c`](https://github.com/damianricobelli/stepperize/commit/bf9694c150e8877a0245ea58533e9c668ecdb193) Thanks [@none23](https://github.com/none23)! - Fix data-completed
