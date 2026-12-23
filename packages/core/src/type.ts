import type { StandardSchemaV1 } from "./types";

const ANYTHING: StandardSchemaV1<never, never> = {
	"~standard": { version: 1, vendor: "stepperize", validate: (value) => ({ value: value as never }) },
};

/**
 * Type a step's data without validating it: a schema that accepts anything.
 * The type is your word, nothing checks it at run time; use a real schema for
 * values you did not write yourself.
 *
 * @example
 * defineStepper([{ id: "plan", schema: type<"free" | "pro">() }]);
 */
export const type = <T>(): StandardSchemaV1<T, T> => ANYTHING as unknown as StandardSchemaV1<T, T>;
