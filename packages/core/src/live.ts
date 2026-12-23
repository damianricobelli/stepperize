import type { Id, Step, StepHandle } from "./types";

const STATE = ["step", "state", "data", "output", "issues", "errors", "isPending"] as const;

/**
 * For bindings whose steppers are read like props (Vue, Svelte, Solid): a step's
 * handle that reads its state again on every access, through `read`, which is
 * where the binding tracks it. The actions come from `actions` once and read
 * nothing, so calling one in an effect tracks nothing.
 */
export function liveStep<S extends readonly Step[], I extends Id<S>>(
	read: () => StepHandle<S, I>,
	{ next, setData, validate }: StepHandle<S, I>,
): StepHandle<S, I> {
	const handle = { next, setData, validate };
	for (const key of STATE) Object.defineProperty(handle, key, { get: () => read()[key], enumerable: true });
	return handle as StepHandle<S, I>;
}
