import type { Options, Step, UniqueStepIds } from "@stepperize/core";
import { StepperController } from "./controller";
import { createDefinition, type Definition } from "./definition";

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
export type { ControllerSource, MaybeGetter } from "./controller";
export { StepperController } from "./controller";
export type { Definition } from "./definition";

/** The flow and its controller, without the primitives: for your own markup. */
export function defineStepper<const S extends readonly Step[] & UniqueStepIds<S>>(
	steps: S,
	options: Options<S> = {},
): Definition<S> {
	return createDefinition(steps, options, (host, source) => new StepperController(host, steps, options, source));
}
