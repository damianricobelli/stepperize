import type { Options, Step, UniqueStepIds } from "@stepperize/core";
import { createDefinition, type Definition } from "./definition";
import { createPrimitives, type Primitives } from "./primitives";

// Named one by one: a bundled `export type *` is published as `export *`, which
// would declare `createStepper` and others that this entry does not have.
export type {
	Code,
	FieldErrors,
	Flow,
	FlowData,
	FlowOutput,
	GuardContext,
	Id,
	Input,
	Issue,
	Options,
	Output,
	Reason,
	Result,
	Snapshot,
	StandardSchemaV1,
	Step,
	StepHandle,
	StepOf,
	Stepper,
	StepState,
	UniqueStepIds,
} from "@stepperize/core";
export { type } from "@stepperize/core";
export type { Definition, ProviderProps } from "./definition";
export type { Primitives } from "./primitives";
export type * from "./types";

/** Define a typed flow: composables, a Provider and accessible, unstyled UI primitives. */
export function defineStepper<const S extends readonly Step[] & UniqueStepIds<S>>(
	steps: S,
	options?: Options<S>,
): Definition<S> & { Stepper: Primitives<S> } {
	const { definition, scope } = createDefinition(steps, options);
	return { ...definition, Stepper: createPrimitives(scope) };
}
