---
name: stepperize
description: Build, change, debug or migrate multi-step flows (wizards, multi-step forms, onboarding, checkout, steppers) with Stepperize v9 in React, Vue, Svelte, Solid, Angular, Lit or plain HTML. Use when a task involves a stepper or wizard, per-step validation, branching or conditional steps, saving and resuming a flow, a step in the URL, any @stepperize/* package, or upgrading Stepperize from v8 to v9.
---

# Stepperize

One typed definition of the steps, a state machine that runs them, and unstyled, accessible primitives. Every binding has the same API.

## Pick the package

Check `package.json` first. Use the binding of the framework the project already has, and check the installed major version: this skill is about v9.

| Framework | Package | Own a flow | Docs index |
| --- | --- | --- | --- |
| React 18, 19 | `@stepperize/react` | `checkout.useStepper(options?)` | https://www.stepperize.com/docs/v9/react/llms.txt |
| Vue 3.5+ | `@stepperize/vue` | `checkout.useStepper(options?)`, no `.value` | https://www.stepperize.com/docs/v9/vue/llms.txt |
| Svelte 5 | `@stepperize/svelte` | `checkout.useStepper(options?)` | https://www.stepperize.com/docs/v9/svelte/llms.txt |
| Solid 1.9 (Solid 2: `@stepperize/solid/v2`) | `@stepperize/solid` | `checkout.useStepper(options?)` | https://www.stepperize.com/docs/v9/solid/llms.txt |
| Angular | `@stepperize/angular` | `checkout.injectStepper(options?)`, a signal: `stepper()` | https://www.stepperize.com/docs/v9/angular/llms.txt |
| Lit | `@stepperize/lit` | `checkout.controller(this, options?)`, read `.value` | https://www.stepperize.com/docs/v9/lit/llms.txt |
| Plain HTML | `@stepperize/core` | `createStepper(steps, options?)`, `bindStepper` from `@stepperize/core/dom` | https://www.stepperize.com/docs/v9/html/llms.txt |
| None (tests, servers) | `@stepperize/core` | `createStepper(steps, options?)` | https://www.stepperize.com/docs/v9/core/llms.txt |

## Start here

```tsx
"use client";
import { defineStepper } from "@stepperize/react";
import { z } from "zod";

// Once, at module scope: never inside a component.
const checkout = defineStepper(
  [
    { id: "shipping", title: "Shipping", schema: z.object({ address: z.string().min(1) }) },
    { id: "payment", title: "Payment", schema: z.object({ card: z.string().length(16) }) },
    { id: "review", title: "Review" },
  ],
  { linear: true },
);

export function Checkout() {
  const stepper = checkout.useStepper({ onFinish: (output) => placeOrder(output) });

  return (
    <section>
      <h2>{stepper.current.title}</h2>
      {stepper.match({
        shipping: (_step, data) => <ShippingForm defaultValues={data} onSubmit={stepper.next} />,
        payment: (_step, data) => <PaymentForm defaultValues={data} onSubmit={stepper.next} />,
        review: () => <Review data={stepper.data} onConfirm={() => stepper.next()} />,
      })}
      {stepper.issues()?.map((issue) => <p key={issue.message}>{issue.message}</p>)}
      <button type="button" disabled={stepper.isFirst} onClick={() => stepper.prev()}>
        Back
      </button>
    </section>
  );
}
```

`schema` is any Standard Schema (Zod, Valibot, ArkType). For typed data without validation use `schema: type<T>()`, with `type` from the same package.

## Rules

- `next(data?)` saves the data, validates it, completes the step and moves. Do not validate before calling it, and do not write a guard that only validates.
- `next`, `prev` and `goTo` resolve with `{ accepted: true, to, data }` or `{ accepted: false, reason }`; when `reason` is `"invalid"` there are `issues`. Await the result and test `result.accepted`, never its truthiness.
- `next()` on the last step finishes the flow: put the submit in `onFinish(output, data)`, return its promise, and read `isPending` and `isFinished`. Do not keep a "submitted" state of your own.
- A step that only some people need goes in the `when` option. A fork in the path goes in the `next` option. Do not skip steps with `goTo`.
- `data` is what was typed and may be a draft, so read it with `?.`. `output` is what the schemas of the completed steps produced.
- `prev()` takes no arguments. To keep a draft, call `setData(id, values)` before it.
- For "Step 2 of 3" use `position + 1` and `path.length`, not `index` and `steps.length`: `path` leaves out the steps that do not apply.
- To save and resume, use the `onChange(snapshot)` and `snapshot` options. To follow a URL, use `step`, `onChange` and `onInvalidStep`.
- To share one flow between components, use `checkout.Provider` or `checkout.Stepper.Root` and read it with `useStepperContext()`. A second `useStepper()` is a second, independent flow.
- Do not destructure the stepper's state in Vue, Svelte or Solid: it loses reactivity.
- Prefer the `Stepper` primitives to hand-written ARIA. Style them with `data-state="pending | current | complete"`. For your own markup or React Native, import from the binding's `/headless` entry.

Code with `beforeStepChange`, `data.get()`, `data.set()`, `status()`, `setComplete()` or `next({ data, complete })` is v8. Do not write it in a v9 project.

## Read more

Fetch only what the task needs. Every docs page is Markdown at its URL plus `.md`.

- The project's framework: its docs index in the table above.
- [API digest and every page](https://www.stepperize.com/llms.txt)
- [Moves and their results](https://www.stepperize.com/docs/v9/react/concepts/moves.md)
- [Branching and conditional steps](https://www.stepperize.com/docs/v9/react/guides/branching.md)
- [Forms: React Hook Form, TanStack Form, Conform](https://www.stepperize.com/docs/v9/react/forms.md)
- [Migrate from v8 (React)](https://www.stepperize.com/docs/v9/react/migration-agent.md): run the codemod, then follow these rules for what it leaves.
- [Blocks](https://www.stepperize.com/blocks.md): complete steppers to install with the shadcn CLI (React only).
- [Stepper Studio](https://www.stepperize.com/studio.md): generate a flow for shadcn/ui from a config (React only).
